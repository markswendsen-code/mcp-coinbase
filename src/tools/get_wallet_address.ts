import { z } from "zod";
import { browserManager } from "../browser.js";

export const getWalletAddressSchema = z.object({
  symbol: z
    .string()
    .describe(
      'Cryptocurrency symbol to get deposit address for (e.g., "BTC", "ETH", "SOL")'
    ),
});

export type GetWalletAddressInput = z.infer<typeof getWalletAddressSchema>;

export async function getWalletAddress(
  input: GetWalletAddressInput
): Promise<string> {
  const { symbol } = input;

  try {
    await browserManager.ensureLoggedIn();

    // Try the receive/deposit page for the specific asset
    const page = await browserManager.navigateTo(
      `https://www.coinbase.com/assets/${symbol.toUpperCase()}/receive`
    );

    // Wait for the page to load
    await page.waitForTimeout(3000);

    let address = "";
    let network = "";
    let memo = "";

    try {
      // Try various selectors for the wallet address
      const addressSelectors = [
        '[data-testid="wallet-address"]',
        '[data-testid="deposit-address"]',
        '[class*="WalletAddress"]',
        '[class*="wallet-address"]',
        '[class*="deposit-address"]',
        'input[readonly][value*="0x"]',
        'input[readonly][value*="bc1"]',
        'input[readonly][value*="1A"]',
        '[aria-label*="address"]',
        '[aria-label*="Address"]',
      ];

      for (const selector of addressSelectors) {
        const el = await page.$(selector);
        if (el) {
          const text = await el.textContent();
          const value = await el.getAttribute("value");
          address = (text || value || "").trim();
          if (address && address.length > 10) break;
        }
      }

      // Try to get network info
      const networkEl = await page.$(
        '[data-testid="network"], [class*="network"], [class*="Network"]'
      );
      if (networkEl) network = (await networkEl.textContent()) || "";

      // Try to get memo/tag (for XRP, ATOM, etc.)
      const memoEl = await page.$(
        '[data-testid="memo"], [data-testid="tag"], [class*="memo"], [class*="Memo"]'
      );
      if (memoEl) memo = (await memoEl.textContent()) || "";
    } catch {
      // Ignore selector errors
    }

    // If still no address found, try the general send/receive page
    if (!address) {
      try {
        await page.goto("https://www.coinbase.com/send-receive", {
          waitUntil: "networkidle",
          timeout: 30000,
        });
        await page.waitForTimeout(2000);

        // Search for the asset
        const searchInput = await page.$(
          'input[placeholder*="Search"], input[type="search"]'
        );
        if (searchInput) {
          await searchInput.fill(symbol.toUpperCase());
          await page.waitForTimeout(1500);

          const assetOption = await page.$(
            `[data-testid="${symbol.toLowerCase()}"], button:has-text("${symbol.toUpperCase()}")`
          );
          if (assetOption) {
            await assetOption.click();
            await page.waitForTimeout(2000);

            // Try to get address again
            const addressEl = await page.$(
              '[data-testid="wallet-address"], [class*="address"], input[readonly]'
            );
            if (addressEl) {
              address =
                (await addressEl.textContent()) ||
                (await addressEl.getAttribute("value")) ||
                "";
              address = address.trim();
            }
          }
        }
      } catch {
        // Ignore fallback errors
      }
    }

    if (!address) {
      return [
        `${symbol.toUpperCase()} Deposit Address`,
        "=".repeat(50),
        "",
        "Could not retrieve wallet address. This may be because:",
        "1. Login failed or session expired",
        "2. The Coinbase page layout has changed",
        `3. ${symbol.toUpperCase()} may not be supported on Coinbase`,
        "4. You may need to generate an address first on the Coinbase website",
        "",
        `Current page: ${page.url()}`,
        "",
        `Tip: Visit https://www.coinbase.com/assets/${symbol.toUpperCase()}/receive directly to get your address.`,
      ].join("\n");
    }

    const lines = [
      `${symbol.toUpperCase()} Deposit Address`,
      "=".repeat(50),
      "",
      `Cryptocurrency: ${symbol.toUpperCase()}`,
      `Deposit Address: ${address}`,
    ];

    if (network.trim()) {
      lines.push(`Network: ${network.trim()}`);
    }

    if (memo.trim()) {
      lines.push(`Memo/Tag: ${memo.trim()}`);
      lines.push(
        "",
        "IMPORTANT: This asset requires both an address AND a memo/tag.",
        "Sending without the memo/tag may result in permanent loss of funds."
      );
    }

    lines.push(
      "",
      "WARNING: Always double-check this address before sending funds.",
      "Only send the correct cryptocurrency to this address.",
      "",
      `Retrieved at: ${new Date().toUTCString()}`
    );

    return lines.join("\n");
  } catch (error) {
    return `Error fetching wallet address: ${(error as Error).message}\n\nPlease ensure COINBASE_EMAIL and COINBASE_PASSWORD environment variables are set correctly.`;
  }
}
