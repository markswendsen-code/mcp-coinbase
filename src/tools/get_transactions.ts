import { z } from "zod";
import { browserManager } from "../browser.js";

export const getTransactionsSchema = z.object({
  limit: z
    .number()
    .int()
    .positive()
    .optional()
    .default(20)
    .describe("Maximum number of transactions to retrieve (default: 20)"),
});

export type GetTransactionsInput = z.infer<typeof getTransactionsSchema>;

interface Transaction {
  date: string;
  type: string;
  asset: string;
  amount: string;
  value: string;
  status: string;
}

export async function getTransactions(
  input: GetTransactionsInput
): Promise<string> {
  const { limit } = input;

  try {
    await browserManager.ensureLoggedIn();
    const page = await browserManager.navigateTo(
      "https://www.coinbase.com/transactions"
    );

    // Wait for transactions to load
    await page.waitForTimeout(3000);

    const transactions: Transaction[] = [];

    try {
      // Try to find transaction rows
      const txRows = await page.$$(
        '[data-testid="transaction-row"], [class*="TransactionRow"], [class*="transaction-row"], tr[class*="transaction"]'
      );

      for (const row of txRows.slice(0, limit)) {
        try {
          const dateEl = await row.$('[class*="date"], [class*="Date"], td:nth-child(1)');
          const typeEl = await row.$('[class*="type"], [class*="Type"], td:nth-child(2)');
          const assetEl = await row.$('[class*="asset"], [class*="Asset"], td:nth-child(3)');
          const amountEl = await row.$('[class*="amount"], [class*="Amount"], td:nth-child(4)');
          const valueEl = await row.$('[class*="value"], [class*="Value"], td:nth-child(5)');
          const statusEl = await row.$('[class*="status"], [class*="Status"], td:nth-child(6)');

          const date = dateEl ? (await dateEl.textContent()) || "" : "";
          const type = typeEl ? (await typeEl.textContent()) || "" : "";
          const asset = assetEl ? (await assetEl.textContent()) || "" : "";
          const amount = amountEl ? (await amountEl.textContent()) || "" : "";
          const value = valueEl ? (await valueEl.textContent()) || "" : "";
          const status = statusEl ? (await statusEl.textContent()) || "" : "Completed";

          if (date || type || asset) {
            transactions.push({
              date: date.trim(),
              type: type.trim(),
              asset: asset.trim(),
              amount: amount.trim(),
              value: value.trim(),
              status: status.trim(),
            });
          }
        } catch {
          // Skip malformed rows
        }
      }
    } catch {
      // Ignore selector errors
    }

    if (transactions.length === 0) {
      // Fallback: try broader scraping
      try {
        const rawData = await page.evaluate(() => {
          const elements = document.querySelectorAll(
            "[class*='transaction'], [class*='history'], [class*='trade']"
          );
          const texts: string[] = [];
          elements.forEach((el) => {
            const text = (el as HTMLElement).innerText;
            if (text && text.length < 300 && text.length > 10) {
              texts.push(text);
            }
          });
          return texts.slice(0, 30);
        });

        if (rawData.length > 0) {
          return [
            `Transaction History (raw scrape, up to ${limit} items):`,
            "=".repeat(50),
            ...rawData,
            "",
            "Note: Structured parsing failed. Raw page data shown above.",
          ].join("\n");
        }
      } catch {
        // Ignore fallback errors
      }

      return [
        "Transaction History:",
        "=".repeat(50),
        "No transactions found. This may be because:",
        "1. Login failed or session expired",
        "2. The Coinbase transactions page layout has changed",
        "3. No transaction history exists",
        "",
        `Current page: ${page.url()}`,
      ].join("\n");
    }

    const lines = [
      `Coinbase Transaction History (last ${Math.min(transactions.length, limit)})`,
      "=".repeat(70),
      "",
      `${"Date".padEnd(15)} ${"Type".padEnd(12)} ${"Asset".padEnd(10)} ${"Amount".padEnd(20)} ${"Value".padEnd(15)} Status`,
      "-".repeat(90),
    ];

    for (const tx of transactions) {
      lines.push(
        `${tx.date.padEnd(15)} ${tx.type.padEnd(12)} ${tx.asset.padEnd(10)} ${tx.amount.padEnd(20)} ${tx.value.padEnd(15)} ${tx.status}`
      );
    }

    lines.push("");
    lines.push(`Total transactions shown: ${transactions.length}`);
    lines.push(`Retrieved at: ${new Date().toUTCString()}`);

    return lines.join("\n");
  } catch (error) {
    return `Error fetching transactions: ${(error as Error).message}\n\nPlease ensure COINBASE_EMAIL and COINBASE_PASSWORD environment variables are set correctly.`;
  }
}
