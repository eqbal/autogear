import { footer } from './footer.js'
import { newsletter } from './newsletter.js'

export const page = body => `<main>${body}</main>${newsletter()}${footer()}`
