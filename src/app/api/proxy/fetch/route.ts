import { NextResponse } from 'next/server';
import { fetchUSProxies } from '@/lib/proxy-utils';

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const proxies = await fetchUSProxies();
        return NextResponse.json({ success: true, proxies });
    } catch (error: any) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
