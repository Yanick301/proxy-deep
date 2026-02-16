import { NextRequest, NextResponse } from 'next/server';
import { checkProxy, parseProxy } from '@/lib/proxy-utils';

export async function POST(req: NextRequest) {
    try {
        const { proxy } = await req.json();

        if (!proxy) {
            return NextResponse.json({ error: 'Proxy string required' }, { status: 400 });
        }

        const parsed = parseProxy(proxy);
        if (!parsed) {
            return NextResponse.json({
                isValid: false,
                error: 'Invalid proxy format',
                proxy: { raw: proxy }
            });
        }

        const status = await checkProxy(parsed);
        return NextResponse.json(status);

    } catch (error) {
        return NextResponse.json({
            error: 'Internal server error',
            isValid: false
        }, { status: 500 });
    }
}
