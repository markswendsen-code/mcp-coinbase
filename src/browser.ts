import { chromium } from "playwright-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";
import type { Browser, BrowserContext, Page } from "playwright-core";

chromium.use(StealthPlugin());

class BrowserManager {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private page: Page | null = null;
  private loggedIn = false;

  async getPage(): Promise<Page> {
    if (!this.browser) {
      this.browser = await chromium.launch({
        headless: true,
        args: [
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--disable-blink-features=AutomationControlled",
        ],
      });
    }

    if (!this.context) {
      this.context = await this.browser.newContext({
        userAgent:
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        viewport: { width: 1280, height: 800 },
      });
    }

    if (!this.page || this.page.isClosed()) {
      this.page = await this.context.newPage();
    }

    return this.page;
  }

  async login(): Promise<void> {
    const email = process.env.COINBASE_EMAIL;
    const password = process.env.COINBASE_PASSWORD;
    const twoFaCode = process.env.COINBASE_2FA_CODE;

    if (!email || !password) {
      throw new Error(
        "COINBASE_EMAIL and COINBASE_PASSWORD environment variables are required"
      );
    }

    const page = await this.getPage();

    try {
      await page.goto("https://login.coinbase.com/signin", {
        waitUntil: "networkidle",
        timeout: 30000,
      });

      // Fill in email
      const emailInput = await page.waitForSelector(
        'input[type="email"], input[name="email"], input[data-testid="email-input"]',
        { timeout: 10000 }
      );
      if (!emailInput) throw new Error("Email input not found");
      await emailInput.fill(email);

      // Click continue/next button
      const continueBtn = await page.waitForSelector(
        'button[type="submit"], button:has-text("Continue"), button:has-text("Next"), button:has-text("Sign in")',
        { timeout: 5000 }
      );
      if (continueBtn) await continueBtn.click();

      // Fill in password (may be on same page or next page)
      const passwordInput = await page.waitForSelector(
        'input[type="password"], input[name="password"], input[data-testid="password-input"]',
        { timeout: 10000 }
      );
      if (!passwordInput) throw new Error("Password input not found");
      await passwordInput.fill(password);

      // Click sign in button
      const signInBtn = await page.waitForSelector(
        'button[type="submit"], button:has-text("Sign in"), button:has-text("Log in")',
        { timeout: 5000 }
      );
      if (signInBtn) await signInBtn.click();

      // Handle 2FA
      await this.handle2FA(page, twoFaCode);

      // Wait for successful login
      await page.waitForURL(/coinbase\.com\/(dashboard|home|trade|assets)/, {
        timeout: 30000,
      });

      this.loggedIn = true;
    } catch (error) {
      // Check if we're already on a dashboard page
      const currentUrl = page.url();
      if (
        currentUrl.includes("dashboard") ||
        currentUrl.includes("home") ||
        currentUrl.includes("trade")
      ) {
        this.loggedIn = true;
        return;
      }
      throw new Error(`Login failed: ${(error as Error).message}`);
    }
  }

  private async handle2FA(page: Page, twoFaCode?: string): Promise<void> {
    try {
      // Check for 2FA prompt
      const twoFaInput = await page.waitForSelector(
        'input[name="otp"], input[data-testid="otp-input"], input[placeholder*="code"], input[aria-label*="code"]',
        { timeout: 8000 }
      );

      if (twoFaInput) {
        if (twoFaCode) {
          // Use provided 2FA code
          await twoFaInput.fill(twoFaCode);
          const submitBtn = await page.$(
            'button[type="submit"], button:has-text("Verify"), button:has-text("Continue")'
          );
          if (submitBtn) await submitBtn.click();
        } else {
          // Wait up to 60 seconds for user to complete 2FA manually
          console.error(
            "2FA required. Please complete 2FA in the browser or set COINBASE_2FA_CODE env var. Waiting 60s..."
          );
          await page.waitForURL(
            /coinbase\.com\/(dashboard|home|trade|assets)/,
            { timeout: 60000 }
          );
        }
      }
    } catch {
      // No 2FA prompt found, continue
    }
  }

  async ensureLoggedIn(): Promise<void> {
    if (this.loggedIn) {
      // Verify session is still valid
      const page = await this.getPage();
      const currentUrl = page.url();
      if (
        !currentUrl.includes("login") &&
        !currentUrl.includes("signin") &&
        currentUrl.includes("coinbase.com")
      ) {
        return;
      }
    }
    await this.login();
  }

  async navigateTo(url: string): Promise<Page> {
    await this.ensureLoggedIn();
    const page = await this.getPage();
    await page.goto(url, { waitUntil: "networkidle", timeout: 30000 });
    return page;
  }

  async close(): Promise<void> {
    if (this.page && !this.page.isClosed()) {
      await this.page.close();
    }
    if (this.context) {
      await this.context.close();
    }
    if (this.browser) {
      await this.browser.close();
    }
    this.browser = null;
    this.context = null;
    this.page = null;
    this.loggedIn = false;
  }
}

export const browserManager = new BrowserManager();
