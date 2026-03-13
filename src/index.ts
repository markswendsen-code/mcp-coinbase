#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";

import { getPrices, getPricesSchema } from "./tools/get_prices.js";
import { getPortfolio, getPortfolioSchema } from "./tools/get_portfolio.js";
import {
  getTransactions,
  getTransactionsSchema,
} from "./tools/get_transactions.js";
import { buyCrypto, buyCryptoSchema } from "./tools/buy_crypto.js";
import { sellCrypto, sellCryptoSchema } from "./tools/sell_crypto.js";
import {
  getWalletAddress,
  getWalletAddressSchema,
} from "./tools/get_wallet_address.js";

const server = new Server(
  {
    name: "io.github.markswendsen-code/mcp-coinbase",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// List all available tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "get_prices",
        description:
          "Get current cryptocurrency prices from Coinbase. Uses the public Coinbase API - no authentication required.",
        inputSchema: {
          type: "object",
          properties: {
            symbols: {
              type: "array",
              items: { type: "string" },
              description:
                'List of cryptocurrency symbols (e.g., ["BTC", "ETH", "SOL"])',
              default: ["BTC", "ETH", "SOL"],
            },
            currency: {
              type: "string",
              description: "Fiat currency to price against (default: USD)",
              default: "USD",
            },
          },
        },
      },
      {
        name: "get_portfolio",
        description:
          "Get your Coinbase portfolio balances and values. Requires COINBASE_EMAIL and COINBASE_PASSWORD environment variables.",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "get_transactions",
        description:
          "Get recent transaction history from Coinbase. Requires COINBASE_EMAIL and COINBASE_PASSWORD environment variables.",
        inputSchema: {
          type: "object",
          properties: {
            limit: {
              type: "number",
              description: "Maximum number of transactions to retrieve (default: 20)",
              default: 20,
            },
          },
        },
      },
      {
        name: "buy_crypto",
        description:
          "Place a buy order for cryptocurrency on Coinbase. Set confirm to false (default) for a preview, or true to execute. Requires COINBASE_EMAIL and COINBASE_PASSWORD environment variables.",
        inputSchema: {
          type: "object",
          properties: {
            symbol: {
              type: "string",
              description: 'Cryptocurrency symbol to buy (e.g., "BTC", "ETH")',
            },
            amount_usd: {
              type: "number",
              description: "Amount in USD to spend",
            },
            confirm: {
              type: "boolean",
              description:
                "If false, returns preview only. If true, executes the order.",
              default: false,
            },
          },
          required: ["symbol", "amount_usd"],
        },
      },
      {
        name: "sell_crypto",
        description:
          "Place a sell order for cryptocurrency on Coinbase. Set confirm to false (default) for a preview, or true to execute. Requires COINBASE_EMAIL and COINBASE_PASSWORD environment variables.",
        inputSchema: {
          type: "object",
          properties: {
            symbol: {
              type: "string",
              description: 'Cryptocurrency symbol to sell (e.g., "BTC", "ETH")',
            },
            amount_crypto: {
              type: "number",
              description: "Amount of cryptocurrency to sell (in crypto units)",
            },
            confirm: {
              type: "boolean",
              description:
                "If false, returns preview only. If true, executes the order.",
              default: false,
            },
          },
          required: ["symbol", "amount_crypto"],
        },
      },
      {
        name: "get_wallet_address",
        description:
          "Get your Coinbase deposit address for a cryptocurrency. Requires COINBASE_EMAIL and COINBASE_PASSWORD environment variables.",
        inputSchema: {
          type: "object",
          properties: {
            symbol: {
              type: "string",
              description:
                'Cryptocurrency symbol to get deposit address for (e.g., "BTC", "ETH")',
            },
          },
          required: ["symbol"],
        },
      },
    ],
  };
});

// Handle tool calls
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case "get_prices": {
        const input = getPricesSchema.parse(args ?? {});
        const result = await getPrices(input);
        return {
          content: [{ type: "text", text: result }],
        };
      }

      case "get_portfolio": {
        const input = getPortfolioSchema.parse(args ?? {});
        const result = await getPortfolio(input);
        return {
          content: [{ type: "text", text: result }],
        };
      }

      case "get_transactions": {
        const input = getTransactionsSchema.parse(args ?? {});
        const result = await getTransactions(input);
        return {
          content: [{ type: "text", text: result }],
        };
      }

      case "buy_crypto": {
        const input = buyCryptoSchema.parse(args ?? {});
        const result = await buyCrypto(input);
        return {
          content: [{ type: "text", text: result }],
        };
      }

      case "sell_crypto": {
        const input = sellCryptoSchema.parse(args ?? {});
        const result = await sellCrypto(input);
        return {
          content: [{ type: "text", text: result }],
        };
      }

      case "get_wallet_address": {
        const input = getWalletAddressSchema.parse(args ?? {});
        const result = await getWalletAddress(input);
        return {
          content: [{ type: "text", text: result }],
        };
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return {
        content: [
          {
            type: "text",
            text: `Invalid input: ${error.errors.map((e) => `${e.path.join(".")}: ${e.message}`).join(", ")}`,
          },
        ],
        isError: true,
      };
    }

    return {
      content: [
        {
          type: "text",
          text: `Error: ${(error as Error).message}`,
        },
      ],
      isError: true,
    };
  }
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Coinbase MCP server running on stdio");
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
