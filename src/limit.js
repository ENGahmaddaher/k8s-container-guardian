const express = require('express');
const client = require('prom-client');
const fs = require('fs');
const { execSync } = require('child_process');
const os = require('os');

const app = express();
const PORT = 8080;
const register = new client.Registry();

// ============================================
// Auto-Discovery
// ============================================

// Get Pod name from /etc/hostname (Kubernetes default)
const POD_NAME = process.env.POD_NAME || (() => {
  try {
    return fs.readFileSync('/etc/hostname', 'utf8').trim();
  } catch(e) {
    return os.hostname();
  }
})();

// Get Namespace from service account file
const NAMESPACE = process.env.POD_NAMESPACE || (() => {
  try {
    return fs.readFileSync('/var/run/secrets/kubernetes.io/serviceaccount/namespace', 'utf8').trim();
  } catch(e) {
    return 'unknown';
  }
})();

// Find oldest process (main container) in the Pod
function findMainPid() {
  const pids = fs.readdirSync('/proc')
    .filter(x => !isNaN(parseInt(x)))
    .map(x => parseInt(x));
  
  let oldestPid = null;
  let oldestStartTime = Infinity;
  
  for (const pid of pids) {
    try {
      const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
      const startTime = parseInt(stat.split(' ')[21]); // Field 22 = start time
      
      if (startTime < oldestStartTime && pid !== process.pid) {
        oldestStartTime = startTime;
        oldestPid = pid;
      }
    } catch(e) {}
  }
  
  return oldestPid || pids[0];
}

// Verify we can access the main container's mount namespace
function getTargetMount() {
  const mainPid = findMainPid();
  if (mainPid) {
    try {
      execSync(`ls /proc/${mainPid}/root/ 2>/dev/null`);
      return mainPid;
    } catch(e) {}
  }
  return process.pid;
}

// Labels for all metrics (for filtering in Prometheus)
const labels = {
  pod: POD_NAME,
  namespace: NAMESPACE,
  node: os.hostname()
};

// ============================================
// Metrics Definition (Gauges)
// ============================================
const inodesGauge = new client.Gauge({
  name: 'pod_inodes_usage_percent',
  help: 'Percentage of used inodes in pod',
  labelNames: ['pod', 'namespace', 'node'],
  registers: [register]
});

const pidsGauge = new client.Gauge({
  name: 'pod_pids_count',
  help: 'Number of processes in pod',
  labelNames: ['pod', 'namespace', 'node'],
  registers: [register]
});

const fdsGauge = new client.Gauge({
  name: 'pod_fds_open',
  help: 'Number of open file descriptors',
  labelNames: ['pod', 'namespace', 'node'],
  registers: [register]
});

const diskGauge = new client.Gauge({
  name: 'pod_disk_usage_percent',
  help: 'Disk usage percentage',
  labelNames: ['pod', 'namespace', 'node'],
  registers: [register]
});

const pidLimitGauge = new client.Gauge({
  name: 'pod_pid_limit',
  help: 'PID limit for the pod',
  labelNames: ['pod', 'namespace', 'node'],
  registers: [register]
});

// ============================================
// Collect all metrics
// ============================================
function collectMetrics() {
  try {
    const targetPid = getTargetMount();
    
    // 1. Total processes count
    const allPids = fs.readdirSync('/proc').filter(x => !isNaN(parseInt(x))).length;
    pidsGauge.set(labels, allPids);
    
    // 2. PID limit (ulimit -u)
    try {
      const limit = parseInt(execSync('ulimit -u', {shell:'/bin/bash', stdio: 'pipe' }).toString().trim());
      pidLimitGauge.set(labels, limit);
    } catch(e) { pidLimitGauge.set(labels, 0); }
    
    // 3. Open file descriptors of the main process
    if (targetPid && targetPid !== process.pid) {
      try {
        const fdCount = fs.readdirSync(`/proc/${targetPid}/fd`).length;
        fdsGauge.set(labels, fdCount);
      } catch(e) { fdsGauge.set(labels, 0); }
    } else {
      fdsGauge.set(labels, 0);
    }
    
    // 4. Inodes usage (from main container's perspective)
    if (targetPid) {
      try {
        const dfOutput = execSync(`nsenter -t ${targetPid} -m df -i / 2>/dev/null`, { stdio: 'pipe' }).toString();
        const lines = dfOutput.split('\n');
        for (const line of lines) {
          if (line.includes('/') && !line.includes('Filesystem')) {
            const parts = line.split(/\s+/);
            if (parts.length >= 5) {
              const percent = parseInt(parts[4].replace('%', ''));
              inodesGauge.set(labels, percent);
            }
          }
        }
      } catch(e) { inodesGauge.set(labels, 0); }
      
      // 5. Disk usage (from main container's perspective)
      try {
        const dfOutput = execSync(`nsenter -t ${targetPid} -m df -h / 2>/dev/null`, { stdio: 'pipe' }).toString();
        const lines = dfOutput.split('\n');
        for (const line of lines) {
          if (line.includes('/') && !line.includes('Filesystem')) {
            const parts = line.split(/\s+/);
            if (parts.length >= 5) {
              const percent = parseInt(parts[4].replace('%', ''));
              diskGauge.set(labels, percent);
            }
          }
        }
      } catch(e) { diskGauge.set(labels, 0); }
    }
    
  } catch (error) {
    console.error('Error collecting metrics:', error.message);
  }
}

// ============================================
// HTTP Server (Prometheus endpoint)
// ============================================

// Main metrics endpoint - Prometheus scrapes this
app.get('/metrics', async (req, res) => {
  collectMetrics();
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
});

// Health check endpoint for Kubernetes probes
app.get('/health', (req, res) => {
  res.status(200).send('OK');
});

// Start the HTTP server
app.listen(PORT, () => {
  console.log(`✅ Guardian Auto-Discovery running`);
  console.log(`📊 Pod: ${POD_NAME}`);
  console.log(`📊 Namespace: ${NAMESPACE}`);
  console.log(`📊 Node: ${os.hostname()}`);
  console.log(`📊 Metrics: http://localhost:${PORT}/metrics`);
});
