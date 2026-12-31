// Set before Express and its middleware capture environment settings.
process.env.NODE_ENV = "test";
delete process.env.CLAMAV_SOCKET;
delete process.env.CLIENT_ORIGIN;
process.env.TRUST_PROXY_HOPS = "0";
