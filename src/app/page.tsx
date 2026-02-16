'use client';

import { useState } from 'react';
import { Shield, Zap, Activity, CheckCircle, XCircle, Play, Loader2 } from 'lucide-react';
import axios from 'axios';
import { ProxyStatus } from '@/lib/proxy-utils';

export default function Home() {
  const [proxyInput, setProxyInput] = useState('');
  const [checking, setChecking] = useState(false);
  const [results, setResults] = useState<ProxyStatus[]>([]);
  const [stats, setStats] = useState({ total: 0, valid: 0, avgLatency: 0 });
  const [rotationStats, setRotationStats] = useState({ alive: 0, dead: 0 });
  const [targetUrl, setTargetUrl] = useState('https://myhiddenlinks.com/170');
  const [running, setRunning] = useState(false);
  const [backgroundMode, setBackgroundMode] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [logs, setLogs] = useState<{ msg: string, type: 'info' | 'success' | 'err' }[]>([]);

  const addLog = (msg: string, type: 'info' | 'success' | 'err' = 'info') => {
    setLogs(prev => [...prev.slice(-49), { msg, type }]);
  };

  const handleCheck = async () => {
    setChecking(true);
    setResults([]);
    const lines = proxyInput.trim().split('\n').filter(l => l.trim());

    let validCount = 0;
    let totalLatency = 0;
    const newResults: ProxyStatus[] = [];

    // Process in batches to avoid overwhelming the API/Browser
    const BATCH_SIZE = 5;
    for (let i = 0; i < lines.length; i += BATCH_SIZE) {
      const batch = lines.slice(i, i + BATCH_SIZE);
      const promises = batch.map(line =>
        axios.post('/api/proxy/check', { proxy: line })
          .then(res => res.data)
          .catch(() => ({ isValid: false, proxy: { raw: line }, error: "Failed to check" }))
      );

      const batchResults = await Promise.all(promises);
      newResults.push(...batchResults);
      setResults(prev => [...prev, ...batchResults]); // Real-time updates

      // Update stats
      batchResults.forEach(r => {
        if (r.isValid) {
          validCount++;
          totalLatency += r.latency || 0;
        }
      });

      setStats({
        total: newResults.length,
        valid: validCount,
        avgLatency: validCount > 0 ? Math.round(totalLatency / validCount) : 0
      });
    }

    setChecking(false);
  };

  const handleFetchProxies = async () => {
    setFetching(true);
    addLog('📡 Fetching fresh US residential proxies from GitHub...', 'info');
    try {
      const response = await axios.get('/api/proxy/fetch');
      if (response.data.success) {
        const proxyStrings = response.data.proxies.map((p: any) => p.raw).join('\n');
        setProxyInput(proxyStrings);
        addLog(`✅ Successfully loaded ${response.data.proxies.length} US proxies`, 'success');
      }
    } catch (error: any) {
      addLog(`❌ Failed to fetch proxies: ${error.message}`, 'err');
    }
    setFetching(false);
  };

  const handleStartTraffic = async () => {
    if (!proxyInput.trim()) return alert('Please enter or load proxies first');

    setRunning(true);
    setBackgroundMode(true);
    addLog(`🚀 Starting background traffic generation to ${targetUrl}`, 'info');
    addLog(`📤 Sending ${proxyInput.split('\n').filter(l => l.trim()).length} proxies to server...`, 'info');

    try {
      const response = await axios.post('/api/traffic/start', {
        proxies: proxyInput,
        targetUrl
      });

      if (response.data.success) {
        addLog(`✅ Server accepted task! Clicks are now running in the background.`, 'success');
        addLog(`💡 You can close this window, the work will continue.`, 'info');
      } else {
        addLog(`❌ Server error: ${response.data.error}`, 'err');
        setRunning(false);
        setBackgroundMode(false);
      }
    } catch (error: any) {
      addLog(`❌ Failed to start background task: ${error.message}`, 'err');
      setRunning(false);
      setBackgroundMode(false);
    }
  };

  const validProxies = results.filter(r => r.isValid);

  return (
    <main className="min-h-screen bg-black text-white p-8 font-sans selection:bg-purple-500/30">
      <div className="max-w-6xl mx-auto space-y-8">

        {/* Header */}
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-purple-500/10 rounded-lg border border-purple-500/20">
              <Shield className="w-6 h-6 text-purple-400" />
            </div>
            <div>
              <h1 className="text-2xl font-bold bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">
                Deo Proxy Manager
              </h1>
              <p className="text-xs text-neutral-500 font-mono">Vercel Edition v1.0</p>
            </div>
          </div>
          <div className="flex gap-4 text-sm font-mono text-neutral-400">
            {backgroundMode && (
              <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30">
                <div className="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></div>
                <span className="text-emerald-400">Background Active</span>
              </div>
            )}
            <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-purple-500/10 border border-purple-500/30">
              <Zap className="w-4 h-4 text-purple-400" />
              <span className="text-purple-300">Pro Mode</span>
            </div>
            <input
              type="text"
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              className="px-4 py-1.5 bg-neutral-900 border border-neutral-800 rounded-lg focus:outline-none focus:border-purple-500/50 w-64 text-xs"
              placeholder="Target URL"
            />
            <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-neutral-900 border border-neutral-800">
              <Activity className={`${running ? 'animate-pulse text-emerald-400' : 'text-neutral-500'} w-4 h-4`} />
              <span>{running ? 'Running' : 'Idle'}</span>
            </div>
          </div>
        </header>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <StatCard label="Total Proxies" value={stats.total} icon={<Shield className="text-blue-400" />} />
          <StatCard label="Valid" value={stats.valid} sub={`${Math.round((stats.valid / (stats.total || 1)) * 100)}% Success`} icon={<CheckCircle className="text-emerald-400" />} />
          <StatCard label="Avg Latency" value={`${stats.avgLatency}ms`} icon={<Zap className="text-amber-400" />} />
          <StatCard label="IP Rotation" value={rotationStats.alive} sub={`${rotationStats.dead} Dead`} icon={<Activity className="text-purple-400" />} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 h-[600px]">

          {/* Input Section */}
          <div className="glass-card rounded-2xl p-6 flex flex-col gap-4">
            <div className="flex justify-between items-center">
              <h2 className="font-semibold flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-purple-500"></span>
                Input Proxies
              </h2>
              <button
                onClick={handleFetchProxies}
                disabled={fetching}
                className="text-[10px] uppercase tracking-tighter bg-purple-500/10 hover:bg-purple-500/20 text-purple-400 px-2 py-1 rounded border border-purple-500/20 transition-all"
              >
                {fetching ? <Loader2 className="animate-spin w-3 h-3" /> : 'Load US Pro'}
              </button>
            </div>
            <textarea
              value={proxyInput}
              onChange={(e) => setProxyInput(e.target.value)}
              className="flex-1 bg-black/50 border border-white/10 rounded-xl p-4 font-mono text-xs focus:outline-none focus:border-purple-500/50 transition-colors resize-none"
              placeholder="ip:port&#10;user:pass@ip:port&#10;socks5://..."
            />
            <button
              onClick={handleCheck}
              disabled={checking || !proxyInput.trim()}
              className="w-full py-3 bg-neutral-900 border border-neutral-800 rounded-xl hover:bg-neutral-800 transition-all font-semibold disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {checking ? <Loader2 className="animate-spin w-4 h-4" /> : <Shield className="w-4 h-4" />}
              {checking ? 'Verifying...' : 'Verify Proxies'}
            </button>
          </div>

          {/* Results Section */}
          <div className="glass-card rounded-2xl p-6 flex flex-col gap-4 overflow-hidden">
            <div className="flex justify-between items-center">
              <h2 className="font-semibold flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                Results & Logs
              </h2>
              <button
                onClick={running ? () => setRunning(false) : handleStartTraffic}
                disabled={checking || (!proxyInput.trim() && !running)}
                className={`text-xs px-4 py-1.5 rounded-full transition-all flex items-center gap-1 font-bold
                   ${running
                    ? 'bg-red-500/20 text-red-400 hover:bg-red-500/30'
                    : 'bg-purple-500 text-white hover:bg-purple-600 shadow-lg shadow-purple-500/20'}`}
              >
                {running ? <><Loader2 className="animate-spin w-3 h-3" /> Stop</> : <><Play className="w-3 h-3" /> Start Traffic</>}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-2 custom-scrollbar font-mono text-xs">
              {logs.length > 0 ? (
                <div className="space-y-1 mb-4 border-b border-white/5 pb-4">
                  {logs.map((log, i) => (
                    <div key={i} className={`flex gap-2 ${log.type === 'success' ? 'text-emerald-400' : log.type === 'err' ? 'text-red-400' : 'text-neutral-400'}`}>
                      <span>&gt;</span> {log.msg}
                    </div>
                  ))}
                </div>
              ) : results.length === 0 && (
                <div className="h-full flex items-center justify-center text-neutral-600 font-mono text-sm">
                  Waiting for verification...
                </div>
              )}
              {results.map((res, i) => (
                <div key={i} className={`p-3 rounded-lg border flex items-center justify-between text-xs font-mono transition-all
                  ${res.isValid
                    ? 'bg-emerald-500/5 border-emerald-500/20 text-emerald-100'
                    : 'bg-red-500/5 border-red-500/20 text-red-100 opacity-60'}`}
                >
                  <div className="flex items-center gap-3">
                    {res.isValid ? <CheckCircle className="w-4 h-4 text-emerald-500" /> : <XCircle className="w-4 h-4 text-red-500" />}
                    <span className="truncate max-w-[200px]">{res.proxy.host}:{res.proxy.port}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    {res.isValid && (
                      <div className="flex flex-col items-end gap-1">
                        <span className="text-neutral-400">{res.proxy.type.toUpperCase()}</span>
                        <div className="flex gap-1">
                          {Array.from({ length: 3 }).map((_, idx) => (
                            <div key={idx} className={`w-1.5 h-1.5 rounded-full ${idx < ((res as any).fails || 0) ? 'bg-red-500' : 'bg-emerald-500'}`}></div>
                          ))}
                        </div>
                      </div>
                    )}
                    <span className={res.latency && res.latency < 500 ? 'text-emerald-400' : 'text-amber-400'}>
                      {res.latency ? `${res.latency}ms` : 'FAIL'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>
      </div>
    </main >
  );
}

function StatCard({ label, value, sub, icon }: any) {
  return (
    <div className="glass-card p-4 rounded-xl flex items-center justify-between">
      <div>
        <p className="text-xs text-neutral-400 font-mono mb-1">{label}</p>
        <div className="flex items-baseline gap-2">
          <h3 className="text-2xl font-bold">{value}</h3>
          {sub && <span className="text-xs text-emerald-400">{sub}</span>}
        </div>
      </div>
      <div className="p-2 bg-white/5 rounded-lg border border-white/5">
        {icon}
      </div>
    </div>
  );
}
