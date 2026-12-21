export default async function (t) {
  await t.setup({ help: true });
  await t.step(5);
  await t.shot('help');
  const text = await t.page.evaluate(() => document.querySelector('#ui .help')?.innerText ?? '');
  t.log(text.replace(/\n/g, ' | '));
  t.expect(/\bE\b/.test(text), 'help names E for punch');
  t.expect(/space/i.test(text), 'help names SPACE');
  t.expect(/arrow|[↑↓←→]/i.test(text), 'help mentions arrow keys for codes');
  t.expect(/\bR\b/.test(text) && /\bH\b/.test(text), 'help names R and H');
  t.expect(!/shift/i.test(text), 'no SHIFT');
  t.expect(!/\bhook\b/i.test(text), 'no hook');
  t.expect(!/\bguard\b/i.test(text), 'no guard');
  t.expect(!/\b[JKL]\b/.test(text), 'no J / K / L keys');
  t.expect(!/right mouse|\bRMB\b/i.test(text), 'no right mouse');

  const cards = await t.page.evaluate(() => [...document.querySelectorAll('#ui .card')].map((c) => c.innerText).join(' | '));
  t.log('cards', cards.replace(/\n/g, ' '));
  t.expect(!/\b(hook|guard|shift)\b/i.test(cards), 'combo cards have no hook/guard/shift text');
}
