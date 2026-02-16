import axios from 'axios';
import { HttpsProxyAgent } from 'https-proxy-agent';
import { SocksProxyAgent } from 'socks-proxy-agent';

export type ProxyType = 'http' | 'socks4' | 'socks5';

export interface ProxyInfo {
    host: string;
    port: number;
    username?: string;
    password?: string;
    type: ProxyType;
    raw: string;
}

export interface ProxyStatus {
    proxy: ProxyInfo;
    isValid: boolean;
    latency?: number;
    country?: string;
    error?: string;
}

export function parseProxy(raw: string): ProxyInfo | null {
    const clean = raw.trim();
    if (!clean) return null;

    // Formats:
    // 1. ip:port
    // 2. ip:port:user:pass
    // 3. user:pass@ip:port
    // 4. protocol://...

    let protocol: ProxyType = 'http';
    let host = '';
    let port = 80;
    let username: string | undefined;
    let password: string | undefined;

    try {
        if (clean.includes('://')) {
            const url = new URL(clean);
            protocol = url.protocol.replace(':', '') as ProxyType;
            host = url.hostname;
            port = parseInt(url.port);
            username = url.username || undefined;
            password = url.password || undefined;
        } else if (clean.includes('@')) {
            const [auth, addr] = clean.split('@');
            const [u, p] = auth.split(':');
            const [h, pt] = addr.split(':');
            username = u;
            password = p;
            host = h;
            port = parseInt(pt);
        } else {
            const parts = clean.split(':');
            if (parts.length === 2) {
                [host, port] = [parts[0], parseInt(parts[1])];
            } else if (parts.length === 4) {
                [host, port, username, password] = [parts[0], parseInt(parts[1]), parts[2], parts[3]];
            }
        }

        if (!host || isNaN(port)) return null;

        return { host, port, username, password, type: protocol, raw };
    } catch {
        return null;
    }
}

export async function checkProxy(proxy: ProxyInfo): Promise<ProxyStatus> {
    const start = Date.now();
    const testUrl = 'http://worldtimeapi.org/api/timezone/Etc/UTC'; // Light test


    const protocols: ProxyType[] = ['http', 'socks5', 'socks4'];

    for (const type of protocols) {
        try {
            let agent;
            const proxyUrl = `${type}://${proxy.username ? `${proxy.username}:${proxy.password}@` : ''}${proxy.host}:${proxy.port}`;

            if (type === 'http') {
                agent = new HttpsProxyAgent(proxyUrl);
            } else {
                agent = new SocksProxyAgent(proxyUrl);
            }

            const response = await axios.get(testUrl, {
                httpsAgent: agent,
                httpAgent: agent,
                timeout: 10000,
                validateStatus: () => true
            });

            if (response.status === 200) {
                return {
                    proxy: { ...proxy, type },
                    isValid: true,
                    latency: Date.now() - start
                };
            }
        } catch (e: any) {
            // Continue to next protocol
        }
    }

    return {
        proxy,
        isValid: false,
        error: 'Failed to connect with any supported protocol'
    };
}

export async function fetchUSProxies(): Promise<ProxyInfo[]> {
    const SOURCES = [
        // US Specific (Priority)
        'https://cdn.jsdelivr.net/gh/proxifly/free-proxy-list@main/proxies/countries/us/data.txt',
        'https://raw.githubusercontent.com/sunny9577/proxy-scraper/master/proxies.txt',
        'https://raw.githubusercontent.com/clarketm/proxy-list/master/proxy-list-raw.txt',
        // High Volume (Global, but we'll take enough to hit 3000+)
        'https://raw.githubusercontent.com/TheSpeedX/PROXY-List/master/http.txt',
        'https://raw.githubusercontent.com/TheSpeedX/PROXY-List/master/socks4.txt',
        'https://raw.githubusercontent.com/TheSpeedX/PROXY-List/master/socks5.txt',
        'https://raw.githubusercontent.com/monosans/proxy-list/main/proxies/http.txt',
        'https://raw.githubusercontent.com/hookzof/socks5_list/master/proxy.txt'
    ];

    let allProxies: ProxyInfo[] = [];

    for (const url of SOURCES) {
        try {
            const response = await axios.get(url, { timeout: 15000 });
            const lines = response.data.split('\n');
            const parsed = lines
                .map((l: string) => parseProxy(l))
                .filter((p: ProxyInfo | null): p is ProxyInfo => p !== null);

            // Combine and de-duplicate
            allProxies = [...allProxies, ...parsed];

            // Limit to avoid memory issues in browser
            if (allProxies.length > 10000) break;
        } catch (error) {
            console.error(`Failed to fetch from ${url}:`, error);
        }
    }

    // De-duplicate by raw string
    const uniqueMap = new Map();
    allProxies.forEach(p => uniqueMap.set(p.raw, p));
    const uniqueProxies = Array.from(uniqueMap.values());

    // Shuffle slightly to mix sources but keep count high
    return uniqueProxies.slice(0, 5000);
}
