const net = require('net');
const dns = require('dns');

dns.resolve4('smtp.gmail.com', (err, addresses) => {
    console.log('IPv4 addresses:', err ?? addresses);
});

dns.resolve6('smtp.gmail.com', (err, addresses) => {
    console.log('IPv6 addresses:', err ?? addresses);
});