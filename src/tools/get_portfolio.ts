import { z } from "zod";
import { browserManager } from "../browser.js";

export const getPortfolioSchema = z.object({});

export type GetPortfolioInput = z.infer<typeof getPortfolioSchema>;

interface AssetBalance {
  name: string;
  symbol: string;
  amount: string;
  value: string;
}

export async function getPortfolio(_input: GetPortfolioInput): Promise<string> {
  try {
    await browserManager.ensureLoggedIn();
    const page = await browserManager.navigateTo(
      "https://www.coinbase.com/dashboard"
    );

    // Wait for portfolio data to load
    await page.waitForTimeout(3000);

    // Try multiple selectors for portfolio data
    const assets: AssetBalance[] = [];

    try {
      // Try to find asset rows in the portfolio
      const assetRows = await page.$$(
        '[data-testid="asset-row"], [class*="AssetRow"], [class*="asset-row"]'
      );

      for (const row of assetRows) {
        try {
          const nameEl = await row.$(
            '[data-testid="asset-name"], [class*="AssetName"]'
          );
          const symbolEl = await row.$(
            '[data-testid="asset-symbol"], [class*="AssetSymbol"]'
          );
          const amountEl = await row.$(
            '[data-testid="asset-amount"], [class*="AssetAmount"]'
          );
          const valueEl = await row.$(
            '[data-testid="asset-value"], [class*="AssetValue"]'
          );

          const name = nameEl ? (await nameEl.textContent()) || "" : "";
          const symbol = symbolEl ? (await symbolEl.textContent()) || "" : "";
          const amount = amountEl ? (await amountEl.textContent()) || "" : "";
          const value = valueEl ? (await valueEl.textContent()) || "" : "";

          if (name || symbol) {
            assets.push({
              name: name.trim(),
              symbol: symbol.trim(),
              amount: amount.trim(),
              value: value.trim(),
            });
          }
        } catch {
          // Skip malformed rows
        }
      }
    } catch {
      // Fallback: try a broader scraping approach
    }

    if (assets.length === 0) {
      // Fallback: try to get any text that looks like portfolio data
      try {
        const pageContent = await page.evaluate(() => {
          // Look for elements with balance/portfolio data
          const elements = document.querySelectorAll(
            "[class*='balance'], [class*='portfolio'], [class*='asset']"
          );
          const texts: string[] = [];
          elements.forEach((el) => {
            const text = (el as HTMLElement).innerText;
            if (text && text.length < 200) texts.push(text);
          });
          return texts.slice(0, 20);
        });

        if (pageContent.length > 0) {
          return [
            "Portfolio Data (raw scrape):",
            "=".repeat(50),
            ...pageContent,
            "",
            "Note: Structured parsing failed. Raw page data shown above.",
          ].join("\n");
        }
      } catch {
        // Ignore fallback errors
      }

      return [
        "Portfolio:",
        "=".repeat(50),
        "No portfolio data found. This may be because:",
        "1. Login failed or session expired",
        "2. The Coinbase dashboard layout has changed",
        "3. No assets are in the portfolio",
        "",
        `Current page: ${page.url()}`,
      ].join("\n");
    }

    const lines = [
      "Coinbase Portfolio",
      "=".repeat(50),
      "",
      `${"Asset".padEnd(20)} ${"Symbol".padEnd(10)} ${"Amount".padEnd(20)} Value`,
      "-".repeat(70),
    ];

    for (const asset of assets) {
      lines.push(
        `${asset.name.padEnd(20)} ${asset.symbol.padEnd(10)} ${asset.amount.padEnd(20)} ${asset.value}`
      );
    }

    lines.push("");
    lines.push(`Total assets: ${assets.length}`);
    lines.push(`Retrieved at: ${new Date().toUTCString()}`);

    return lines.join("\n");
  } catch (error) {
    return `Error fetching portfolio: ${(error as Error).message}\n\nPlease ensure COINBASE_EMAIL and COINBASE_PASSWORD environment variables are set correctly.`;
  }
}
