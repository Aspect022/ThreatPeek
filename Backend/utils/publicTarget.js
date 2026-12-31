/**
 * Stops a public deployment from being used to reach private network addresses.
 * The check runs on every connection, so redirects and linked scripts are covered too.
 */

const axios = require('axios');
const dns = require('dns');
const http = require('http');
const https = require('https');
const net = require('net');

const blocked = new net.BlockList();
[
    ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
    ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.168.0.0', 16]
].forEach(([address, prefix]) => blocked.addSubnet(address, prefix, 'ipv4'));
blocked.addAddress('::', 'ipv6');
blocked.addAddress('::1', 'ipv6');
blocked.addSubnet('fc00::', 7, 'ipv6');
blocked.addSubnet('fe80::', 10, 'ipv6');

const isPrivate = (address) => blocked.check(address, net.isIPv6(address) ? 'ipv6' : 'ipv4');
const refusal = () => new Error('Private network addresses cannot be scanned');

function publicLookup(hostname, options, callback) {
    dns.lookup(hostname, options, (error, result, family) => {
        if (error) return callback(error);
        const addresses = Array.isArray(result) ? result.map((entry) => entry.address) : [result];
        if (addresses.some(isPrivate)) return callback(refusal());
        callback(null, result, family);
    });
}

function publicAgent(Agent) {
    const agent = new Agent({ keepAlive: true, lookup: publicLookup });
    const connect = agent.createConnection;
    agent.createConnection = function (options, callback) {
        // Lookup is skipped for plain IP addresses, so those are checked here.
        if (net.isIP(options.host) && isPrivate(options.host)) throw refusal();
        return connect.call(this, options, callback);
    };
    return agent;
}

/** Checks a scan target up front, so a private address fails at once. */
async function assertPublicTarget(url) {
    const hostname = new URL(url).hostname.replace(/^\[|\]$/g, '');
    const addresses = await dns.promises.lookup(hostname, { all: true }).catch(() => {
        throw new Error(`Could not find ${hostname}`);
    });
    if (addresses.some(({ address }) => isPrivate(address))) throw refusal();
}

/** Makes every axios request refuse private addresses. */
function onlyScanPublicTargets() {
    axios.defaults.httpAgent = publicAgent(http.Agent);
    axios.defaults.httpsAgent = publicAgent(https.Agent);
}

module.exports = { assertPublicTarget, onlyScanPublicTargets };
