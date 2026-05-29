# Container Guardian

A Kubernetes sidecar container that monitors hidden system limits (PIDs, FDs, inodes, disk usage) inside any Pod and exports metrics to Prometheus.

## Problem It Solves

Pods crash silently due to resource limit exhaustion (PIDs, inodes, file descriptors). Standard monitoring (cAdvisor, kube-state-metrics) doesn't track these limits.

## Architecture
Pod
├── app (your container)
└── guardian-auto (sidecar)
│
▼
Prometheus (scrapes /metrics)
│
▼
Alertmanager → Slack
│
▼
Grafana (dashboard)

text

## Quick Start

### 1. Build and Load Image

```bash
cd src
docker build -t container-guardian:latest .
kind load docker-image container-guardian:latest --name your-cluster
2. Deploy
bash
kubectl apply -f service.yaml
kubectl apply -f servicemonitor.yaml
kubectl apply -f pod-with-auto-guardian.yaml
kubectl apply -f prometheus-rule-test.yaml
kubectl apply -f secretSlack.yaml
3. Access Grafana
bash
kubectl port-forward -n monitoring svc/monitoring-grafana 3000:80
# http://localhost:3000 (admin/admin)
Import grafanaDashboard.json

Metrics Exported
Metric	Description
pod_pids_count	Current processes
pod_pid_limit	Max processes allowed
pod_fds_open	Open file descriptors
pod_inodes_usage_percent	Inodes usage %
pod_disk_usage_percent	Disk usage %
Alerts
Alert	Condition
HighPIDUsage	>80% of PID limit for 2m
HighFDsUsage	>500 open files for 2m
HighInodesUsage	>80% for 5m
HighDiskUsage	>85% for 5m
Requirements
Kubernetes cluster with Prometheus Operator

shareProcessNamespace: true in Pod spec

SYS_PTRACE capability

Files
text
├── src/
│   ├── limit.js          # Node.js metrics collector
│   ├── package.json
│   └── Dockerfile
├── pod-with-auto-guardian.yaml
├── service.yaml
├── servicemonitor.yaml
├── prometheus-rule-test.yaml
├── secretSlack.yaml
└── grafanaDashboard.json
How It Works
Sidecar reads /proc and uses nsenter to access main container's mount namespace

Exports metrics on :8080/metrics

ServiceMonitor tells Prometheus where to scrape

Prometheus evaluates rules and sends alerts to Slack

Grafana visualizes all metrics

Auto-Discovery
The sidecar automatically detects:

Pod name (from /etc/hostname)

Namespace (from service account)

Main container PID (oldest process)

No configuration needed per Pod.
```
License
MIT

text

---

**هل تريد إضافة أي قسم معين إلى الـ README؟** 👑
