#!/bin/bash

POD_NAME=$1
NAMESPACE=${2:-default}

if [ -z "$POD_NAME" ]; then
    echo "Usage: ./guardian-fast.sh <pod-name> [namespace]"
    exit 1
fi

echo "🔍 محاولة فحص pod: $POD_NAME"

# وظيفة لتنفيذ أمر داخل pod مع مهلة زمنية
exec_in_pod() {
    kubectl exec -n $NAMESPACE $POD_NAME -- $1 2>/dev/null | head -1
}

# 1. Disk Space
DISK=$(exec_in_pod "df -h /" | awk 'NR==2 {print $5}')
echo "1. Disk Space: ${DISK:-N/A}"

# 2. Inodes
INODES=$(exec_in_pod "df -i /" | awk 'NR==2 {print $5}')
echo "2. Inodes: ${INODES:-N/A}"

# 3. FDs
FDS=$(exec_in_pod "ls /proc/self/fd | wc -l")
echo "3. Open FDs: ${FDS:-N/A}"

# 4. PIDs (محاولة أسرع)
PIDS=$(exec_in_pod "ps | wc -l")
if [ -n "$PIDS" ] && [ "$PIDS" -gt 0 ]; then
    PIDS=$((PIDS - 1))
fi
echo "4. Processes (PIDs): ${PIDS:-N/A}"

# 5. PID Limit
LIMIT=$(exec_in_pod "ulimit -u")
echo "5. PID Limit: ${LIMIT:-N/A}"

# 6. Port Range
PORTS=$(exec_in_pod "cat /proc/sys/net/ipv4/ip_local_port_range")
echo "6. Port Range: ${PORTS:-N/A}"

# 7. TIME_WAIT
TW=$(exec_in_pod "ss -s" | grep -oP 'timewait\s+\K\d+' || echo "0")
echo "7. TIME_WAIT: ${TW:-0}"

echo "=============================================="

# تحذير سريع
if [ -n "$PIDS" ] && [ -n "$LIMIT" ] && [ "$LIMIT" != "unlimited" ]; then
    PERCENT=$((PIDS * 100 / LIMIT))
    if [ $PERCENT -gt 80 ]; then
        echo "⚠️  تنبيه: PIDs قاربت الحد! ($PIDS / $LIMIT = $PERCENT%)"
    fi
fi
