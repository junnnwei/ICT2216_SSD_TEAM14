const { Builder, By, until } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');
const { expect } = require('chai');

// Support GitHub vs Local
const env = process.env.TEST_ENV || 'local';

const seleniumUrl = env === 'github'
  ? 'http://selenium:4444/wd/hub'
  : 'http://localhost:4444/wd/hub';

const serverUrl = env === 'github'
  ? 'https://sitandchat.ddns.net'
  : 'http://localhost:3000';

describe('Login + TOTP Flow', function () {
  this.timeout(20000);
  let driver;

  before(async () => {
    const options = new chrome.Options();
    options.addArguments('--headless', '--no-sandbox', '--disable-dev-shm-usage');

    driver = await new Builder()
      .forBrowser('chrome')
      .setChromeOptions(options)
      .usingServer(seleniumUrl)
      .build();
  });

  after(async () => {
    if (driver) await driver.quit();
  });

  it('should login and show TOTP input', async () => {
    await driver.get(`${serverUrl}/login`);

    await driver.findElement(By.name('email')).sendKeys('2301839@sit.singaporetech.edu.sg');
    await driver.findElement(By.name('password')).sendKeys('Juntest1#');

    await driver.executeScript(`
      const input = document.createElement('input');
      input.name = 'cf-turnstile-response';
      input.value = 'TEST_BYPASS';
      input.type = 'hidden';
      document.querySelector('form').appendChild(input);
    `);

    await driver.findElement(By.css('button[type="submit"]')).click();

    const totpInput = await driver.wait(until.elementLocated(By.name('totp')), 5000);
    expect(await totpInput.isDisplayed()).to.be.true;
  });
});
