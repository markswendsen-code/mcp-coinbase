import { z } from "zod";

export const getPricesSchema = z.object({
  symbols: z
    .array(z.string())
    .optional()
    .default(["BTC", "ETH", "SOL"])
    .describe("List of cryptocurrency symbols to fetch prices for"),
  currency: z
    .string()
    .optional()
    .default("USD")
    .describe("Fiat currency to price against (default: USD)"),
});

export type GetPricesInput = z.infer<typeof getPricesSchema>;

interface CoinbasePriceResponse {
  data: {
    amount: string;
    base: string;
    currency: string;
  };
}

export async function getPrices(input: GetPricesInput): Promise<string> {
  const { symbols, currency } = input;

  const results: Array<{
    symbol: string;
    price: string;
    currency: string;
    error?: string;
  }> = [];

  for (const symbol of symbols) {
    const currencyPair = `${symbol.toUpperCase()}-${currency.toUpperCase()}`;
    const url = `https://api.coinbase.com/v2/prices/${currencyPair}/spot`;

    try {
      const response = await fetch(url, {
        headers: {
          "User-Agent": "mcp-coinbase/1.0.0",
          Accept: "application/json",
        },
      });

      if (!response.ok) {
        results.push({
          symbol: symbol.toUpperCase(),
          price: "N/A",
          currency: currency.toUpperCase(),
          error: `HTTP ${response.status}: ${response.statusText}`,
        });
        continue;
      }

      const data = (await response.json()) as CoinbasePriceResponse;
      const price = parseFloat(data.data.amount);

      results.push({
        symbol: symbol.toUpperCase(),
        price: price.toLocaleString("en-US", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }),
        currency: data.data.currency,
      });
    } catch (error) {
      results.push({
        symbol: symbol.toUpperCase(),
        price: "N/A",
        currency: currency.toUpperCase(),
        error: (error as Error).message,
      });
    }
  }

  const lines = [
    `Cryptocurrency Prices (as of ${new Date().toUTCString()})`,
    "=".repeat(50),
    "",
  ];

  for (const result of results) {
    if (result.error) {
      lines.push(`${result.symbol}: Error - ${result.error}`);
    } else {
      lines.push(`${result.symbol}: ${result.currency} ${result.price}`);
    }
  }

  lines.push("");
  lines.push(`Source: Coinbase Public API`);

  return lines.join("\n");
}
