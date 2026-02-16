import { ProxyInfo } from './proxy-utils';

export type RotationStrategy = 'round-robin' | 'random' | 'least-latency';

export interface ProxyHealth {
    proxy: ProxyInfo;
    fails: number;
    successes: number;
    lastLatency: number;
    isAlive: boolean;
}

export class ProxyPool {
    private pool: ProxyHealth[];
    private currentIndex: number = 0;

    constructor(proxies: ProxyInfo[]) {
        this.pool = proxies.map(p => ({
            proxy: p,
            fails: 0,
            successes: 0,
            lastLatency: 0,
            isAlive: true
        }));
    }

    getNext(strategy: RotationStrategy = 'round-robin'): ProxyInfo | null {
        const aliveOnes = this.pool.filter(p => p.isAlive);
        if (aliveOnes.length === 0) return null;

        let selected: ProxyHealth;

        switch (strategy) {
            case 'random':
                selected = aliveOnes[Math.floor(Math.random() * aliveOnes.length)];
                break;
            case 'least-latency':
                selected = aliveOnes.sort((a, b) => a.lastLatency - b.lastLatency)[0];
                break;
            case 'round-robin':
            default:
                selected = aliveOnes[this.currentIndex % aliveOnes.length];
                this.currentIndex++;
                break;
        }

        return selected.proxy;
    }

    reportResult(proxyRaw: string, success: boolean, latency: number = 0) {
        const entry = this.pool.find(p => p.proxy.raw === proxyRaw);
        if (!entry) return;

        if (success) {
            entry.successes++;
            entry.lastLatency = latency;
            entry.fails = 0; // Reset fails on success
        } else {
            entry.fails++;
            if (entry.fails >= 3) {
                entry.isAlive = false;
            }
        }
    }

    getStats() {
        return {
            total: this.pool.length,
            alive: this.pool.filter(p => p.isAlive).length,
            dead: this.pool.filter(p => !p.isAlive).length
        };
    }
}
