# VMware Projects & VMs IOPS Growth Monitoring (Zabbix + Grafana)

> **Author:** [AmirhesamNiami](https://github.com/AmirhesamNiami)  
> **License:** MIT  
> **Language:** English | [فارسی (README.fa.md)](./README.fa.md)

A **100% automated, zero-extra-vCenter-login** monitoring and capacity-planning package for **Zabbix 7.0 / 8.0** and **Grafana 12 / 13+**.  
It automatically discovers every VMware vCenter project/folder and VM, aggregates disk IOPS (`Read + Write`) at both **VM** and **Project** levels, detects abnormal short-term spikes and sustained week-over-week growth trends, and visualizes live consumption and **percentage growth (`Growth %`)** in a 3-tab transparent Grafana dashboard.

---

## Key Features

- **100% Auto-Sync with Any vCenter:**
  - New VMs discovered by Zabbix `VMware VM discovery` automatically inherit `vm.iops.total` and both growth triggers.
  - New vCenter folders/projects (and nested subfolders) are automatically discovered via native Zabbix **Low-Level Discovery (LLD)** without manual host or item edits.
- **Zero Extra vCenter or Zabbix Logins:**
  - Uses existing native `vmware.vm.vfs.dev.read/write[...,ops]` items for VMs.
  - Uses a **stateless Read-Only Zabbix API Bearer token** (no `user.login` sessions, no external OS scripts, 100% Zabbix HA compatible, no proxy changes required).
- **Mathematically Sound Alerting (Zero Warmup False Positives):**
  - Uses hourly **Zabbix Trends** (`trendavg` + `trendcount`) instead of raw 1-minute history — **60× lighter** on CPU and **0 bytes** of extra `ValueCache` RAM.
  - Built-in **Warmup Guards** (`trendcount >= 168h` / `>= 144h`) and **Recovery Hysteresis** to prevent early false alarms and boundary flapping.
  - Week-over-week comparison eliminates weekend seasonality bias.
- **3-Tab Grafana Dashboard with Dynamic `Growth %`:**
  - **Tab 1 — Overview & Growth Leaders:** Live total datacenter IOPS, hottest project/VM, Top 15 fastest-growing projects & VMs (`%` vs configurable `-$compare_shift`), Top 15 consumers, and Top 10 projects trend.
  - **Tab 2 — Project Deep-Dive & Growth %:** Dynamic `Project` dropdown (auto-populated from LLD), current vs shifted trend overlay, fastest-growing VMs inside the selected project, and a sortable comparison table of all projects.
  - **Tab 3 — VMs Breakdown & Growth %:** Top 15 VMs trend and Top 100 active VMs leaderboard with `Current Avg`, `Previous Avg`, and `Growth %`.

---

## Screenshots

### Architecture Overview
![Automated VMware IOPS Growth Architecture](./docs/images/architecture.jpg)

### Tab 1 — Overview & Growth Leaders
![Tab 1 Overview and Growth Leaders](./docs/images/tab1-overview.jpg)

### Tab 2 — Project Deep-Dive & Growth %
![Tab 2 Project Deep-Dive and Growth](./docs/images/tab2-project-deepdive.jpg)

### Tab 3 — VMs Breakdown & Growth %
![Tab 3 VMs Breakdown and Growth](./docs/images/tab3-vms-breakdown.jpg)

---

## Architecture

```mermaid
flowchart LR
    VC["VMware vCenter\n(Existing VMware Collector)"] --> VM["VMware VMs\n(VMware Guest IOPS Growth Addon)\nvm.iops.total + 2 trendavg triggers"]
    VM -->|"Read-Only Bearer Token\n(1 local API call/min)"| PM["Virtual Host: Projects IOPS Monitor\n(project.iops.master.json)"]
    PM --> LLD["Dependent LLD Rule\n(Auto-Discovery: Projects IOPS)"]
    LLD --> PI["Dependent Items\nProject [X]: Total IOPS\n+ 2 trendavg triggers"]
    VM --> GF["Grafana 3-Tab Dashboard\n(Zabbix Datasource + __expr__ Growth %)"]
    PI --> GF
```

---

## Repository Structure

```text
.
├── LICENSE
├── README.md
├── README.fa.md
├── grafana/
│   └── projects-vms-iops-growth-dashboard.json
└── zabbix/
    ├── vmware-guest-iops-addon.yaml
    ├── projects-iops-monitor-template.yaml
    └── scripts/
        └── project_iops_aggregator.js
```

---

## Prerequisites

- **Zabbix Server:** 7.0 LTS or 8.0+ (with standard `VMware` / `VMware Guest` discovery already collecting `vmware.vm.vfs.dev.read[...,ops]` and `vmware.vm.vfs.dev.write[...,ops]`)
- **Grafana:** 12+ / 13+ (supports `v2beta1` `TabsLayout` and server-side `__expr__` math expressions)
- **Grafana Plugin:** [`alexanderzobnin-zabbix-datasource`](https://grafana.com/grafana/plugins/alexanderzobnin-zabbix-datasource/)

---

## Installation Guide

### Step 1 — Import Zabbix Templates

1. In Zabbix UI, navigate to **Data collection → Templates → Import**.
2. Import **`zabbix/vmware-guest-iops-addon.yaml`**.
   - Link **`VMware Guest IOPS Growth Addon`** to your existing **VMware Guest** template (or add it to the **Host prototype** in `VMware VM discovery`).
   - All existing and newly discovered VMs will automatically start collecting `vm.iops.total`.
3. Import **`zabbix/projects-iops-monitor-template.yaml`**.

### Step 2 — Create a Read-Only Zabbix API Token

1. Create (or reuse) a Zabbix user with a **Read-Only** role that has read permission on your VM host groups.
2. Go to **Users → API tokens → Create API token** (no expiry, enabled) and copy the generated token.

### Step 3 — Create the Virtual Aggregator Host

1. Go to **Data collection → Hosts → Create host**:
   - **Host name:** `Projects-IOPS-Monitor`
   - **Visible name:** `Projects IOPS Monitor`
   - **Host groups:** `Applications`
   - **Templates:** `Projects IOPS Monitor by Zabbix API`
   - **Monitored by:** `Server` *(no proxy needed; fully HA-native)*
2. Under the **Macros** tab of `Projects IOPS Monitor`, configure:

| Macro | Example Value | Description |
| :--- | :--- | :--- |
| `{$ZABBIX.API.URL}` | `https://127.0.0.1/api_jsonrpc.php` | Local Zabbix JSON-RPC API URL |
| `{$ZABBIX.API.TOKEN}` | `<your-read-only-token>` *(Secret text)* | Read-only Bearer API token |
| `{$PROJECT.GROUP.PREFIX}` | `Datacenter/Project ` | Prefix of VMware-discovered project host groups (note trailing space if applicable) |
| `{$PROJ.IOPS.GROWTH.RATIO}` | `1.5` | Short-term 3d vs 14d growth trigger ratio (`+50%`) |
| `{$PROJ.IOPS.SUSTAINED.RATIO}` | `1.3` | Sustained week-over-week growth trigger ratio (`+30%`) |
| `{$PROJ.IOPS.MIN.AVG}` | `300` | Minimum average IOPS floor to avoid low-activity noise |

Within 1–2 minutes, `Auto-Discovery: Projects IOPS` will automatically create one `Project [<Name>]: Total IOPS` item and two growth triggers for every project in your vCenter.

### Step 4 — Import the Grafana Dashboard

1. Open Grafana → **Dashboards → New → Import** and upload **`grafana/projects-vms-iops-growth-dashboard.json`**.
2. At the top of the dashboard:
   - Select your Zabbix datasource in **Zabbix Datasource**.
   - Set **VM Group Prefix** to match your vCenter folder prefix (e.g., `Datacenter/Project` — without trailing slash).
   - Pick any **Project** from the auto-populated dropdown and choose your desired **Compare Growth vs** window (`30m`, `1h`, `6h`, `1d`, `7d`).

---

## Recommended Time Range & `Compare Growth vs` Pairings

| Use Case | Grafana Time Picker | `Compare Growth vs` |
| :--- | :---: | :---: |
| First day (testing / live ramp-up) | `Last 1 hour` or `Last 6 hours` | `30m` or `1h` |
| Daily operations (after 24h) | `Last 24 hours` | `1d` |
| Weekly capacity planning (best after 7d) | `Last 7 days` | `7d` |

---

## Tuning & Troubleshooting

- **Zabbix 8.0 & `useTrends`:** All queries in the dashboard set `useTrends: "false"` for compatibility with Zabbix 8.0 (`trend.get` removed `sortfield`).
- **Large Environments (300+ VMs) — HTTP 500 on 24h+ ranges:** If Zabbix PHP-FPM uses the default `128M` memory limit, querying raw 1-minute history across 500+ VMs over 24 hours can exhaust PHP memory. Increase `php_value[memory_limit]` to **`512M`** (or `1G`) in `/etc/zabbix/php-fpm.conf` and reload `php-fpm`.
- **Warmup Period for Growth Triggers:** Because `trendcount` guards prevent false alarms on new items, the 3d-vs-14d trigger activates after **10 days** of history and the week-over-week trigger activates after **13 days**.

---

## License

This project is licensed under the **MIT License** — see the [LICENSE](./LICENSE) file for details.  
Created by **AmirhesamNiami**.
