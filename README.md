# 🛡️ Container Guardian

> **A intelligent Kubernetes sidecar that detects silent pod killers before they crash your production**

[![Kubernetes](https://img.shields.io/badge/Kubernetes-1.24+-326CE5?logo=kubernetes&logoColor=white)](https://kubernetes.io)
[![Prometheus](https://img.shields.io/badge/Prometheus-Integrated-E6522C?logo=prometheus&logoColor=white)](https://prometheus.io)
[![Grafana](https://img.shields.io/badge/Grafana-Ready-F46800?logo=grafana&logoColor=white)](https://grafana.com)
[![Node.js](https://img.shields.io/badge/Node.js-18+-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org)

---

## 📋 **What Problem Does It Solve?**
┌─────────────────────────────────────────────────────────────┐
│ Your Pod is RUNNING but slowly dying without any logs │
│ │
│ ❌ CPU is normal ❌ Memory is normal │
│ ❌ No errors in logs ❌ No OOM kills │
│ │
│ ⚠️ But 30% of requests are failing with 503 │
│ ⚠️ Pod restarts every few hours for "no reason" │
└─────────────────────────────────────────────────────────────┘

text

**Container Guardian monitors the HIDDEN limits that standard tools miss:**

| Hidden Limit | What Standard Monitoring Shows | What Guardian Shows |
|--------------|-------------------------------|---------------------|
| **PIDs** (processes) | ✅ CPU/Memory normal | 🔴 950/1024 processes (93%) |
| **Inodes** (files) | ✅ Disk space available | 🔴 98% inodes used |
| **FDs** (open files) | ✅ No errors | 🔴 4500 open files |
| **Disk Usage** | ✅ 40% free | 🔴 85% used |

---

## 🏗️ **Architecture**
┌─────────────────────────────────────┐
│ Kubernetes Cluster │
│ │
┌──────────────┐ │ ┌─────────────────────────────┐ │
│ Your Pod │ │ │ my-app Pod │ │
│ │ │ │ ┌─────────┐ ┌───────────┐ │ │
│ ┌────────┐ │ │ │ │ app │ │ Guardian │ │ │
│ │ nginx │ │ │ │ │ (nginx) │ │ Sidecar │ │ │
│ └────────┘ │ │ │ └────┬────┘ └─────┬─────┘ │ │
│ ▲ │ │ │ │ │ │ │
│ │ │ │ │ shareProcessNamespace=true │ │
│ │ │ │ │ │ │ │ │
│ ┌────────┐ │ │ │ └─────┬──────┘ │ │
│ │Guardian│ │ │ │ │ │ │
│ │Sidecar │ │ │ │ :8080/metrics │ │
│ └────┬───┘ │ │ └─────────────┼───────────────┘ │
│ │ │ │ │ │
└───────┼──────┘ │ │ │
│ │ ┌───────────▼───────────┐ │
│ │ │ my-app-metrics │ │
│ │ │ (Service) │ │
│ │ └───────────┬───────────┘ │
│ │ │ │
│ └────────────────┼────────────────────┘
│ │
│ ┌──────────────▼──────────────┐
│ │ ServiceMonitor │
│ │ (tells Prometheus │
│ │ where to scrape) │
│ └──────────────┬──────────────┘
│ │
▼ ▼
┌───────────────┐ ┌─────────────────┐
│ Prometheus │◄─────────────────────────│ Grafana │
│ │ scrapes /metrics every │ │
│ • Stores │ 15s │ • Dashboards │
│ metrics │ │ • Visualizations│
│ • Evaluates │ └─────────────────┘
│ alerts │
│ │ ┌─────────────────┐
└───────┬───────┘ │ Alertmanager │
│ │ │
│ sends alerts │ • Groups │
└────────────────►│ • Routes │
│ • Silences │
└────────┬────────┘
│
▼
┌─────────────────┐
│ Slack │
│ 🔴 HighPIDUsage│
│ 🟠 HighFDsUsage│
│ 🔴 Inodes 98% │
└─────────────────┘

text

---

## 🚀 **Quick Start (5 Minutes)**

### **Prerequisites**
- Kubernetes cluster (Kind, Minikube, or EKS/GKE/AKS)
- Prometheus Operator installed (`kube-prometheus-stack`)
- Slack webhook URL (for alerts)

### **Step 1: Build & Load the Sidecar Image**

```bash
cd src
docker build -t container-guardian:latest .
kind load docker-image container-guardian:latest --name your-cluster
Step 2: Deploy Everything
bash
kubectl apply -f service.yaml
kubectl apply -f servicemonitor.yaml
kubectl apply -f pod-with-auto-guardian.yaml
kubectl apply -f prometheus-rule-test.yaml
kubectl apply -f secretSlack.yaml   # ⚠️ Edit with your Slack webhook first
Step 3: Access Grafana Dashboard
bash
kubectl port-forward -n monitoring svc/monitoring-grafana 3000:80
# Open http://localhost:3000 (admin/admin)
# Import grafanaDashboard.json
Step 4: Verify It's Working
bash
# Check metrics are being collected
kubectl exec -it my-app -c guardian-auto -- wget -qO- http://localhost:8080/metrics

# Check Prometheus targets
kubectl port-forward -n monitoring svc/prometheus-operated 9090:9090
# Open http://localhost:9090/targets → look for "my-app-metrics" (should be UP)
📊 Metrics Exported
Metric	Description	Example Value	Warning Threshold
pod_pids_count	Current processes in pod	28	>80% of limit
pod_pid_limit	Max processes allowed	1024	-
pod_fds_open	Open file descriptors	41	>500
pod_inodes_usage_percent	Inodes usage %	13%	>80%
pod_disk_usage_percent	Disk usage %	34%	>85%
🔔 Alerts (Auto-send to Slack)
Alert	Trigger Condition	Severity
HighPIDUsage	Pod uses >80% of PID limit for 2 minutes	⚠️ Warning
HighFDsUsage	Pod has >500 open files for 2 minutes	⚠️ Warning
HighInodesUsage	Inodes usage >80% for 5 minutes	🔴 Critical
HighDiskUsage	Disk usage >85% for 5 minutes	⚠️ Warning
GuardianMetricsMissing	No metrics for 5 minutes	🔴 Critical
📁 Project Structure
text
container-guardian/
├── src/
│   ├── limit.js           # 🟢 Node.js metrics collector (~200 lines)
│   ├── package.json       # 📦 Dependencies (express, prom-client)
│   └── Dockerfile         # 🐳 Multi-stage container build
├── kube8s/
│   ├── pod-with-auto-guardian.yaml   # Pod with sidecar
│   ├── service.yaml                  # Kubernetes Service
│   ├── servicemonitor.yaml           # Prometheus ServiceMonitor
│   ├── prometheus-rule-test.yaml     # Alert rules
│   ├── secretSlack.yaml              # Slack webhook secret
│   └── grafanaDashboard.json         # Pre-configured dashboard
└── README.md
⚙️ How It Works (Technical Deep Dive)
Auto-Discovery (No Configuration Needed)
The sidecar automatically detects:

Pod name → reads /etc/hostname (Kubernetes default)

Namespace → reads service account file

Main container PID → finds oldest process in shared PID namespace

Key Kubernetes Features Used
Feature	Purpose
shareProcessNamespace: true	Sidecar can see main container's processes
SYS_PTRACE capability	Allows nsenter to enter mount namespace
hostPath: /proc volume	Access to process information
Downward API	Inject namespace into container
ServiceMonitor	Prometheus auto-discovery
Metrics Collection Flow
javascript
1. Find main container PID (oldest process)
2. Enter its mount namespace using `nsenter -t <PID> -m`
3. Execute `df -i /` and `df -h /` to get inodes/disk from main container's perspective
4. Count processes from `/proc`
5. Count file descriptors from `/proc/<PID>/fd`
6. Expose all metrics on `:8080/metrics`
🛠️ Requirements
Kubernetes 1.24+

Prometheus Operator (kube-prometheus-stack)

Node.js 18+ (for building only)

Docker (for building image)

📈 Grafana Dashboard Preview
text
┌─────────────────────────────────────────────────────────────────────────────┐
│  🛡️ Container Guardian - Complete Monitoring                                │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌──────────────┐       │
│  │   PIDs by Pod│ │  PIDs Count  │ │   FDs Open   │ │ Inodes Usage │       │
│  │              │ │   Over Time  │ │              │ │      %       │       │
│  │  my-app  28  │ │     40       │ │     50       │ │     13%      │       │
│  │              │ │     20       │ │     25       │ │      ████    │       │
│  └──────────────┘ └──────────────┘ └──────────────┘ └──────────────┘       │
│                                                                             │
│  ┌──────────────────────────────────────────────────────────────────────┐  │
│  │  PIDs Over Time                                         ┌──────────┐ │  │
│  │  50 ┤                                              ╭─╮  │ Active   │ │  │
│  │  40 ┤                                         ╭───╯ ╰──│ Alerts   │ │  │
│  │  30 ┤                                    ╭───╯        │          │ │  │
│  │  20 ┤                               ╭────╯            │  ✓ None   │ │  │
│  │     └────────────────────────────────────────────────┘ └──────────┘ │  │
│  └──────────────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────────────┘
🤝 Contributing
Issues and pull requests are welcome!

📄 License
MIT © 2024

