import { describe, expect, it } from "vitest";
import { SecurityError, validateUrl } from "./security.js";

const publicDns = async () => ({ address: "93.184.216.34" });

describe("validateUrl", () => {
  it("accepts a valid HTTPS URL", async () => {
    const url = await validateUrl("https://example.com", { dnsLookup: publicDns });
    expect(url.href).toBe("https://example.com/");
  });

  it("rejects HTTP URLs", async () => {
    await expect(validateUrl("http://example.com")).rejects.toThrow(SecurityError);
  });

  it("rejects file:// URLs", async () => {
    await expect(validateUrl("file:///etc/passwd")).rejects.toThrow(SecurityError);
  });

  it("rejects ftp:// URLs", async () => {
    await expect(validateUrl("ftp://example.com")).rejects.toThrow(SecurityError);
  });

  it("rejects invalid URL strings", async () => {
    await expect(validateUrl("not-a-url")).rejects.toThrow(SecurityError);
  });

  it("rejects localhost", async () => {
    await expect(validateUrl("https://localhost")).rejects.toThrow(SecurityError);
  });

  it("rejects 127.0.0.1", async () => {
    await expect(validateUrl("https://127.0.0.1")).rejects.toThrow(SecurityError);
  });

  it("rejects 10.x.x.x", async () => {
    await expect(validateUrl("https://10.0.0.1")).rejects.toThrow(SecurityError);
  });

  it("rejects 192.168.x.x", async () => {
    await expect(validateUrl("https://192.168.1.1")).rejects.toThrow(SecurityError);
  });

  it("rejects 172.16-31.x.x", async () => {
    await expect(validateUrl("https://172.16.0.1")).rejects.toThrow(SecurityError);
    await expect(validateUrl("https://172.31.255.255")).rejects.toThrow(SecurityError);
  });

  it("rejects 169.254.x.x (link-local)", async () => {
    await expect(validateUrl("https://169.254.1.1")).rejects.toThrow(SecurityError);
  });

  it.each(["https://0.0.0.0", "https://0.1.2.3", "https://[::ffff:0.0.0.0]"])(
    "rejects the this-network literal host %s",
    async (raw) => {
      await expect(validateUrl(raw)).rejects.toThrow(SecurityError);
    },
  );

  it("rejects a hostname that resolves to 0.0.0.0", async () => {
    const unspecifiedDns = async () => ({ address: "0.0.0.0" });
    await expect(
      validateUrl("https://rebind.example.com", { dnsLookup: unspecifiedDns }),
    ).rejects.toThrow(SecurityError);
  });

  it("rejects IPv6 loopback [::1]", async () => {
    await expect(validateUrl("https://[::1]")).rejects.toThrow(SecurityError);
  });

  it("rejects IPv4-mapped IPv6 loopback [::ffff:127.0.0.1]", async () => {
    await expect(validateUrl("https://[::ffff:127.0.0.1]")).rejects.toThrow(SecurityError);
  });

  it("rejects IPv4-mapped IPv6 link-local metadata [::ffff:169.254.169.254]", async () => {
    await expect(validateUrl("https://[::ffff:169.254.169.254]")).rejects.toThrow(SecurityError);
  });

  it("rejects IPv4-mapped IPv6 private range [::ffff:10.0.0.1]", async () => {
    await expect(validateUrl("https://[::ffff:10.0.0.1]")).rejects.toThrow(SecurityError);
  });

  it("rejects hex-compressed IPv4-mapped IPv6 [::ffff:a9fe:a9fe]", async () => {
    await expect(validateUrl("https://[::ffff:a9fe:a9fe]")).rejects.toThrow(SecurityError);
  });

  it("rejects hostnames that resolve to private IPs", async () => {
    const privateDns = async () => ({ address: "192.168.1.100" });
    await expect(
      validateUrl("https://evil.example.com", { dnsLookup: privateDns }),
    ).rejects.toThrow(SecurityError);
  });

  it("rejects hostnames that fail to resolve", async () => {
    const failDns = async () => {
      throw new Error("ENOTFOUND");
    };
    await expect(
      validateUrl("https://nonexistent.invalid", { dnsLookup: failDns }),
    ).rejects.toThrow(SecurityError);
  });

  it.each(["https://192.168.1.1", "https://[::1]"])(
    "rejects the private literal host %s even when the resolver reports a public address",
    async (raw) => {
      await expect(validateUrl(raw, { dnsLookup: publicDns })).rejects.toThrow(SecurityError);
    },
  );

  it.each(["https://93.184.216.34", "https://[2606:4700:4700::1111]"])(
    "accepts the public literal host %s when the resolver is unavailable",
    async (raw) => {
      const failDns = async () => {
        throw new Error("ENOTFOUND");
      };
      await expect(validateUrl(raw, { dnsLookup: failDns })).resolves.toBeInstanceOf(URL);
    },
  );

  describe("IPv6 local ranges", () => {
    const resolvesTo = (address: string) => async () => ({ address });

    it.each([
      "https://[fe90::1]",
      "https://[febf::1]",
      "https://[::]",
      "https://[0:0:0:0:0:0:0:0]",
    ])("rejects the literal host %s", async (raw) => {
      await expect(validateUrl(raw)).rejects.toThrow(SecurityError);
    });

    it.each([
      "fe90::1",
      "febf:ffff::1",
      "::",
      "0:0:0:0:0:0:0:0",
      "0000:0000:0000:0000:0000:0000:0000:0000",
    ])("rejects a hostname that resolves to %s", async (address) => {
      await expect(
        validateUrl("https://rebind.example.com", { dnsLookup: resolvesTo(address) }),
      ).rejects.toThrow(SecurityError);
    });

    it.each(["https://[fc0::1]", "https://[fe8::1]", "https://[2606:4700:4700::1111]"])(
      "accepts the non-local literal host %s",
      async (raw) => {
        await expect(validateUrl(raw)).resolves.toBeInstanceOf(URL);
      },
    );
  });
});
