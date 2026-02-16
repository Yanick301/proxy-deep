import { NextRequest, NextResponse } from 'next/server';
import { after } from 'next/server';
import { parseProxy } from '@/lib/proxy-utils';

export const dynamic = 'force-dynamic';
export const maxDuration = 60; // Max duration for Vercel Hobby, update if Pro

export async function POST(req: NextRequest) {
    try {
        const { proxies, targetUrl } = await req.json();
        const parsedProxies = proxies
            .split('\n')
            .map((p: string) => parseProxy(p))
            .filter((p: any) => p !== null);

        if (parsedProxies.length === 0) {
            return NextResponse.json({ success: false, error: 'No proxies provided' }, { status: 400 });
        }

        // Use after() to run the background task
        after(async () => {
            console.log(`Starting background traffic: ${parsedProxies.length} proxies`);

            // Process in batches to stay within Vercel execution limits
            const BATCH_SIZE = 10;
            for (let i = 0; i < parsedProxies.length; i += BATCH_SIZE) {
                const batch = parsedProxies.slice(i, i + BATCH_SIZE);

                // Run batch in parallel
                await Promise.all(batch.map(async (proxy: any) => {
                    try {
                        // We call our own API or the utility directly
                        // Calling our own API /api/click ensures browserless is used correctly
                        await fetch(`${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/api/click`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ proxy: proxy.raw, targetUrl })
                        });
                    } catch (err) {
                        console.error(`Background click failed for ${proxy.host}:`, err);
                    }
                }));

                // Small delay between batches
                await new Promise(resolve => setTimeout(resolve, 1000));
            }
            console.log("Background traffic finished.");
        });

        return NextResponse.json({
            success: true,
            message: 'Traffic started in background',
            count: parsedProxies.length
        });

    } catch (error: any) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
