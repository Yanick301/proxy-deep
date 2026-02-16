import { NextRequest, NextResponse } from 'next/server';
import chromium from '@sparticuz/chromium-min';
import playwright from 'playwright-core';
import { ProxyInfo, parseProxy } from '@/lib/proxy-utils';

// Force dynamic to avid static optimization which breaks playwright
export const dynamic = 'force-dynamic';
export const maxDuration = 30; // 30 seconds max for Hobby plan

export async function POST(req: NextRequest) {
    let browser = null;
    try {
        const { proxy, targetUrl } = await req.json();

        if (!proxy || !targetUrl) {
            return NextResponse.json({ error: 'Missing proxy or targetUrl' }, { status: 400 });
        }

        const parsedProxy = parseProxy(proxy);
        if (!parsedProxy) {
            return NextResponse.json({ error: 'Invalid proxy' }, { status: 400 });
        }

        // Configure Proxy for Playwright
        const proxyConfig = {
            server: `${parsedProxy.type}://${parsedProxy.host}:${parsedProxy.port}`,
            username: parsedProxy.username,
            password: parsedProxy.password,
        };

        // Launch Browser
        // Use Browserless.io (Pro Mode) or Fallback to local/playwright-core
        const BROWSERLESS_TOKEN = "2TzQuSxU1jPUBwy08905ab71f97ea82f9fa8be5bc7d19448b";

        try {
            console.log("Connecting to Browserless.io...");
            // Encode proxy into connection string if needed, but playwright handles it in browser.newContext
            browser = await playwright.chromium.connectOverCDP(
                `wss://chrome.browserless.io?token=${BROWSERLESS_TOKEN}&--proxy-server=${parsedProxy.type}://${parsedProxy.host}:${parsedProxy.port}`
            );
        } catch (error) {
            console.error("Browserless connection failed, falling back to local launch:", error);
            // Local development vs Vercel environment fallback
            if (process.env.NODE_ENV === 'development') {
                const localPlaywright = require('playwright');
                browser = await localPlaywright.chromium.launch({
                    headless: true,
                    proxy: proxyConfig
                });
            } else {
                browser = await playwright.chromium.launch({
                    args: chromium.args,
                    executablePath: await chromium.executablePath(),
                    headless: chromium.headless as boolean,
                    proxy: proxyConfig
                });
            }
        }

        const context = await browser.newContext({
            userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
            viewport: { width: 390, height: 844 },
            deviceScaleFactor: 3,
            isMobile: true,
            hasTouch: true,
            locale: 'en-US',
            timezoneId: 'America/New_York',
        });

        const page = await context.newPage();

        // Navigation Logic
        console.log(`Navigating to ${targetUrl} with proxy ${parsedProxy.host}`);

        try {
            await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
            await page.waitForTimeout(2000);
        } catch (e) {
            console.error("Initial load failed, but continuing...");
        }

        // 1. Splash Button
        try {
            const splashBtn = page.locator("button:has-text('links'), button:has-text('18'), .button").first();
            await splashBtn.waitFor({ state: 'visible', timeout: 10000 });
            await splashBtn.click({ delay: 200 });
            console.log("Splash clicked");
        } catch (e) {
            console.log("Splash button not found or already clicked");
        }

        // 2. Age Modal / Confirmation
        try {
            await page.waitForTimeout(1000);
            const confirmBtn = page.locator("button.confirm, button:has-text('older'), button:has-text('18 or older')").first();
            await confirmBtn.waitFor({ state: 'visible', timeout: 10000 });
            await confirmBtn.click({ delay: 300 });
            console.log("Age confirmed");
        } catch (e) {
            console.log("Confirmation button not found");
        }

        // 3. Monitor for Redirection
        let found = false;
        for (let i = 0; i < 10; i++) {
            if (page.url().includes('onlyfans.com')) {
                found = true;
                break;
            }
            await page.waitForTimeout(1000);
        }

        const title = await page.title();
        const finalUrl = page.url();

        await browser.close();

        return NextResponse.json({
            success: found || finalUrl.includes('onlyfans'),
            title,
            finalUrl,
            proxy: parsedProxy.host
        });

    } catch (error: any) {
        console.error("Automation Error:", error);
        if (browser) await browser.close();
        return NextResponse.json({
            success: false,
            error: error.message
        }, { status: 500 });
    }
}
