import { z } from "zod";
import { browserManager } from "../browser.js";

export const sellCryptoSchema = z.object({
  symbol: z
    .string()
    .describe(
      'Cryptocurrency symbol to sell (e.g., "BTC", "ETH", "SOL")'
    ),
  amount_crypto: z
    .number()
    .positive()
    .describe("Amount of cryptocurrency to sell (in crypto units)"),
  confirm: z
    .boolean()
    .optional()
    .default(false)
    .describe(
      "If false (default), returns a preview/quote. If true, executes the sell order."
    ),
});

export type SellCryptoInput = z.infer<typeof sellCryptoSchema>;

export async function sellCrypto(input: SellCryptoInput): Promise<string> {
  const { symbol, amount_crypto, confirm } = input;

  try {
    await browserManager.ensureLoggedIn();
    const page = await browserManager.navigateTo(
      `https://www.coinbase.com/sell/${symbol.toUpperCase()}`
    );

    // Wait for the sell form to load
    await page.waitForTimeout(3000);

    let quoteInfo = {
      symbol: symbol.toUpperCase(),
      amountCrypto: amount_crypto,
      estimatedUsd: "N/A",
      fee: "N/A",
      total: "N/A",
      rate: "N/A",
    };

    try {
      // Try to toggle to crypto amount input if needed
      const cryptoToggle = await page.$(
        'button:has-text("BTC"), button[aria-label*="crypto"], [data-testid="currency-toggle"]'
      );
      if (cryptoToggle) await cryptoToggle.click();

      // Try to find amount input field
      const amountInput = await page.$(
        'input[data-testid="amount-input"], input[placeholder*="amount"], input[aria-label*="amount"], input[name="amount"]'
      );

      if (amountInput) {
        // Clear and fill the amount
        await amountInput.clear();
        await amountInput.fill(amount_crypto.toString());
        await page.keyboard.press("Tab");
        await page.waitForTimeout(2000);

        // Try to get the quote details
        const feeEl = await page.$(
          '[data-testid="fee"], [class*="fee"], [class*="Fee"]'
        );
        const totalEl = await page.$(
          '[data-testid="total"], [class*="total"], [class*="Total"]'
        );
        const rateEl = await page.$(
          '[data-testid="rate"], [class*="rate"], [class*="Rate"], [class*="price"]'
        );
        const estimatedEl = await page.$(
          '[data-testid="estimated"], [class*="estimated"], [class*="fiat-amount"]'
        );

        if (feeEl) quoteInfo.fee = (await feeEl.textContent()) || "N/A";
        if (totalEl) quoteInfo.total = (await totalEl.textContent()) || "N/A";
        if (rateEl) quoteInfo.rate = (await rateEl.textContent()) || "N/A";
        if (estimatedEl)
          quoteInfo.estimatedUsd =
            (await estimatedEl.textContent()) || "N/A";
      }
    } catch {
      // Ignore quote parsing errors
    }

    if (!confirm) {
      return [
        `Sell Order Preview: ${symbol.toUpperCase()}`,
        "=".repeat(50),
        "",
        `Cryptocurrency: ${quoteInfo.symbol}`,
        `Amount to Sell: ${amount_crypto} ${quoteInfo.symbol}`,
        `Estimated USD proceeds: ${quoteInfo.estimatedUsd}`,
        `Exchange rate: ${quoteInfo.rate}`,
        `Fee: ${quoteInfo.fee}`,
        `Net total: ${quoteInfo.total}`,
        "",
        "PREVIEW ONLY - Order NOT placed.",
        'Set confirm: true to execute this sell order.',
        "",
        `Retrieved at: ${new Date().toUTCString()}`,
      ].join("\n");
    }

    // Execute the sell
    try {
      // Look for preview/review button first
      const previewBtn = await page.$(
        'button:has-text("Preview"), button:has-text("Review"), button[data-testid="preview-button"]'
      );
      if (previewBtn) {
        await previewBtn.click();
        await page.waitForTimeout(2000);
      }

      // Look for confirm/sell button
      const confirmBtn = await page.$(
        'button:has-text("Sell now"), button:has-text("Confirm"), button:has-text("Place order"), button[data-testid="confirm-button"]'
      );

      if (!confirmBtn) {
        return [
          `Sell Order: ${symbol.toUpperCase()}`,
          "=".repeat(50),
          "",
          "ERROR: Could not find the confirm button to execute the order.",
          "The Coinbase UI may have changed. Please complete the sale manually.",
          "",
          `Attempted to sell: ${amount_crypto} ${symbol.toUpperCase()}`,
          `Page URL: ${page.url()}`,
        ].join("\n");
      }

      await confirmBtn.click();
      await page.waitForTimeout(3000);

      // Check for success indicators
      const successEl = await page.$(
        '[data-testid="success"], [class*="success"], [class*="Success"]:has-text("sold")'
      );
      const currentUrl = page.url();
      const successMessage = successEl
        ? (await successEl.textContent()) || ""
        : "";

      return [
        `Sell Order Executed: ${symbol.toUpperCase()}`,
        "=".repeat(50),
        "",
        `Cryptocurrency: ${quoteInfo.symbol}`,
        `Amount Sold: ${amount_crypto} ${quoteInfo.symbol}`,
        `Estimated USD proceeds: ${quoteInfo.estimatedUsd}`,
        `Fee: ${quoteInfo.fee}`,
        "",
        successMessage
          ? `Status: ${successMessage.trim()}`
          : "Order submitted. Check your Coinbase dashboard for confirmation.",
        `Page: ${currentUrl}`,
        `Executed at: ${new Date().toUTCString()}`,
      ].join("\n");
    } catch (execError) {
      return `Error executing sell order: ${(execError as Error).message}\n\nThe order may not have been placed. Please check your Coinbase account.`;
    }
  } catch (error) {
    return `Error with sell operation: ${(error as Error).message}\n\nPlease ensure COINBASE_EMAIL and COINBASE_PASSWORD environment variables are set correctly.`;
  }
}
