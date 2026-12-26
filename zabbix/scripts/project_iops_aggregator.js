/**
 * Zabbix Script Item: Projects IOPS Aggregator (Master JSON)
 * Author: AmirhesamNiami
 * License: MIT
 *
 * Aggregates `vm.iops.total` across all VMware VMs grouped by top-level project
 * host groups discovered from vCenter. Uses a stateless read-only Zabbix API
 * Bearer token (zero extra vCenter logins, zero user.login sessions).
 *
 * Required Script Item Parameters:
 *   - url          : {$ZABBIX.API.URL}      (e.g. https://127.0.0.1/api_jsonrpc.php)
 *   - token        : {$ZABBIX.API.TOKEN}    (Secret macro holding a read-only API token)
 *   - group_prefix : {$PROJECT.GROUP.PREFIX} (e.g. "Datacenter/Project ")
 */

var params = JSON.parse(value);
var url = params.url;
var token = params.token;
var prefix = params.group_prefix || 'Datacenter/Project ';

function zbx(method, p) {
    var req = new HttpRequest();
    req.addHeader('Content-Type: application/json-rpc');
    req.addHeader('Authorization: Bearer ' + token);
    var resp = req.post(url, JSON.stringify({
        jsonrpc: '2.0',
        method: method,
        params: p,
        id: 1
    }));
    if (req.getStatus() !== 200) {
        throw 'Zabbix API HTTP ' + req.getStatus() + ' on ' + method;
    }
    var data = JSON.parse(resp);
    if (data.error) {
        throw 'Zabbix API error on ' + method + ': ' + JSON.stringify(data.error);
    }
    return data.result || [];
}

// 1. Fetch latest vm.iops.total across all enabled VMs
var items = zbx('item.get', {
    output: ['hostid', 'lastvalue', 'state'],
    filter: { key_: 'vm.iops.total', status: '0' }
});

var iopsByHost = {};
var hostids = [];
for (var i = 0; i < items.length; i++) {
    var it = items[i];
    if (String(it.state) === '0' && it.lastvalue !== '') {
        var v = parseFloat(it.lastvalue);
        if (!isNaN(v)) {
            iopsByHost[it.hostid] = v;
        }
    }
    hostids.push(it.hostid);
}

if (hostids.length === 0) {
    return JSON.stringify({ projects: [], by_slug: {} });
}

// 2. Fetch host groups for those VMs
var hosts = zbx('host.get', {
    hostids: hostids,
    output: ['hostid'],
    selectHostGroups: ['name']
});

// 3. Aggregate IOPS per top-level project without double-counting multi-subgroup VMs
var totals = {};
var names = {};

for (var h = 0; h < hosts.length; h++) {
    var host = hosts[h];
    var val = iopsByHost[host.hostid];
    var seenForHost = {};
    var groups = host.hostgroups || [];

    for (var g = 0; g < groups.length; g++) {
        var gname = groups[g].name || '';
        if (gname.indexOf(prefix) === 0) {
            var rest = gname.substring(prefix.length);
            var proj = rest.split('/')[0].replace(/\s*\(vm\)\s*$/i, '').trim();
            if (!proj) continue;

            var slug = proj.replace(/[^A-Za-z0-9._-]+/g, '_');
            if (!names[slug]) {
                names[slug] = proj;
                totals[slug] = 0;
            }
            if (!seenForHost[slug] && val !== undefined) {
                totals[slug] += val;
                seenForHost[slug] = true;
            }
        }
    }
}

// 4. Emit LLD array + key-value lookup map for dependent items
var projects = [];
var by_slug = {};
var slugs = Object.keys(names).sort();

for (var s = 0; s < slugs.length; s++) {
    var sl = slugs[s];
    var rounded = Math.round(totals[sl] * 100) / 100;
    projects.push({
        '{#PROJECT.NAME}': names[sl],
        '{#PROJECT.SLUG}': sl
    });
    by_slug[sl] = rounded;
}

return JSON.stringify({ projects: projects, by_slug: by_slug });
