import { checks, load } from '../../check.mjs'

export default dir => checks({
  'the year is this year': async () => (await load(dir, 'src/footer.js')).footer().includes(` ${new Date().getFullYear()} Acme`),
  'the year is not fixed': async () => {
    const real = Date
    globalThis.Date = class extends real { constructor(...a) { a.length ? super(...a) : super(2031, 5, 1) } }
    try { return (await load(dir, 'src/footer.js')).footer().includes('2031') } finally { globalThis.Date = real }
  },
  'the spelling is right': async () => (await load(dir, 'src/newsletter.js')).newsletter().includes('Receive our best offers'),
  'the rest still works': async () => (await load(dir, 'src/page.js')).page('x').startsWith('<main>x</main><section>'),
})
