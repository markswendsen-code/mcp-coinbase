import { z } from "zod";
import { browserManager } from "../browser.js";

export const buyCryptoSchema = z.object({
  symbol: z
    .string()
    .describe(
      'Cryptocurrency symbol to buy (e.g., "BTC", "ETH", "SOL")'
    ),
  amount_usd: z
    .number()
    .positive()
    .describe("Amount in USD to spend on the purchase"),
  confirm: z
    .boolean()
    .optional()
    .default(false)
    .describe(
      "If false (default), returns a preview/quote. If true, executes the buy order."
    ),
});

export type BuyCryptoInput = z.infer<typeof buyCryptoSchema>;

export async function buyCrypto(input: BuyCryptoInput): Promise<string> {
  const { symbol, amount_usd, confirm } = input;

  try {
    await browserManager.ensureLoggedIn();
    const page = await browserManager.navigateTo(
      `https://www.coinbase.com/buy/${symbol.toUpperCase()}`
    );

    // Wait for the buy form to load
    await page.waitForTimeout(3000);

    let quoteInfo = {
      symbol: symbol.toUpperCase(),
      amountUsd: amount_usd,
      estimatedAmount: "N/A",
      fee: "N/A",
      total: "N/A",
      rate: "N/A",
    };

    try {
      // Try to find amount input field
      const amountInput = await page.$(
        'input[data-testid="amount-input"], input[placeholder*="amount"], input[aria-label*="amount"], input[name="amount"]'
      );

      if (amountInput) {
        // Clear and fill the amount
        await amountInput.clear();
        await amountInput.fill(amount_usd.toString());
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
          '[data-testid="estimated"], [class*="estimated"], [class*="crypto-amount"]'
        );

        if (feeEl) quoteInfo.fee = (await feeEl.textContent()) || "N/A";
        if (totalEl) quoteInfo.total = (await totalEl.textContent()) || "N/A";
        if (rateEl) quoteInfo.rate = (await rateEl.textContent()) || "N/A";
        if (estimatedEl)
          quoteInfo.estimatedAmount =
            (await estimatedEl.textContent()) || "N/A";
      }
    } catch {
      // Ignore quote parsing errors
    }

    if (!confirm) {
      return [
        `Buy Order Preview: ${symbol.toUpperCase()}`,
        "=".repeat(50),
        "",
        `Cryptocurrency: ${quoteInfo.symbol}`,
        `Amount (USD): $${amount_usd.toFixed(2)}`,
        `Estimated ${quoteInfo.symbol} amount: ${quoteInfo.estimatedAmount}`,
        `Exchange rate: ${quoteInfo.rate}`,
        `Fee: ${quoteInfo.fee}`,
        `Total: ${quoteInfo.total}`,
        "",
        "PREVIEW ONLY - Order NOT placed.",
        'Set confirm: true to execute this buy order.',
        "",
        `Retrieved at: ${new Date().toUTCString()}`,
      ].join("\n");
    }

    // Execute the buy
    try {
      // Look for preview/review button first
      const previewBtn = await page.$(
        'button:has-text("Preview"), button:has-text("Review"), button[data-testid="preview-button"]'
      );
      if (previewBtn) {
        await previewBtn.click();
        await page.waitForTimeout(2000);
      }

      // Look for confirm/buy button
      const confirmBtn = await page.$(
        'button:has-text("Buy now"), button:has-text("Confirm"), button:has-text("Place order"), button[data-testid="confirm-button"]'
      );

      if (!confirmBtn) {
        return [
          `Buy Order: ${symbol.toUpperCase()}`,
          "=".repeat(50),
          "",
          "ERROR: Could not find the confirm button to execute the order.",
          "The Coinbase UI may have changed. Please complete the purchase manually.",
          "",
          `Attempted to buy: $${amount_usd.toFixed(2)} of ${symbol.toUpperCase()}`,
          `Page URL: ${page.url()}`,
        ].join("\n");
      }

      await confirmBtn.click();
      await page.waitForTimeout(3000);

      // Check for success indicators
      const successEl = await page.$(
        '[data-testid="success"], [class*="success"], [class*="Success"]:has-text("purchased")'
      );
      const currentUrl = page.url();
      const successMessage = successEl
        ? (await successEl.textContent()) || ""
        : "";

      return [
        `Buy Order Executed: ${symbol.toUpperCase()}`,
        "=".repeat(50),
        "",
        `Cryptocurrency: ${quoteInfo.symbol}`,
        `Amount Spent (USD): $${amount_usd.toFixed(2)}`,
        `Estimated ${quoteInfo.symbol} received: ${quoteInfo.estimatedAmount}`,
        `Fee: ${quoteInfo.fee}`,
        "",
        successMessage
          ? `Status: ${successMessage.trim()}`
          : "Order submitted. Check your Coinbase dashboard for confirmation.",
        `Page: ${currentUrl}`,
        `Executed at: ${new Date().toUTCString()}`,
      ].join("\n");
    } catch (execError) {
      return `Error executing buy order: ${(execError as Error).message}\n\nThe order may not have been placed. Please check your Coinbase account.`;
    }
  } catch (error) {
    return `Error with buy operation: ${(error as Error).message}\n\nPlease ensure COINBASE_EMAIL and COINBASE_PASSWORD environment variables are set correctly.`;
  }
}
