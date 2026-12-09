/**
 * The privacy policy and the terms of service, as plain data.
 *
 * Both are drafts: nobody with legal training has reviewed them.
 */

export type LegalDoc = 'privacy' | 'terms'

export interface LegalSection {
  heading: string
  /** A string is a paragraph; an array is a bulleted list. */
  body: (string | string[])[]
}

export interface LegalDocument {
  title: string
  version: string
  intro: string
  sections: LegalSection[]
}

const OPERATOR = 'William Tower'
const CONTACT = 'William.tower@gmail.com'

const privacy: LegalDocument = {
  title: 'Privacy Policy',
  version: '2026-12-07',
  intro:
    'This policy explains what personal information Learning Studio collects, why, who receives it, how long it is kept, and what you can do about it.',
  sections: [
    {
      heading: 'Who we are',
      body: [`Learning Studio is run by ${OPERATOR}.`, `Contact: ${CONTACT}`],
    },
    {
      heading: 'What we collect and why',
      body: [
        'We collect only what the service needs to work.',
        [
          'Your account: your email address, username and password. The password is stored as a one-way hash, never as plain text. We use these to sign you in and to write to you about your account. When you sign up we also record which version of this policy and the Terms of Service you accepted, and when.',
          'Your profile, if you fill it in: name, bio, avatar, location, website, GitHub username, LinkedIn address, the languages you prefer, your experience level and your learning goals. All of these are optional.',
          'Your learning record: the courses you enrol in, the lesson cards and exercises you complete, your answers, points, streaks and trophies. We use it to save your place and to choose which card to show you next.',
          'The code you write: code you run in lessons, exercises and the playground is sent to our servers and run in an isolated container. We keep the code you submit as an answer so that you can come back to it.',
          'Your questions to the AI tutor: your message, together with the lesson card and the code you are working on, so the tutor can answer about your own code.',
          'What you post: forum threads, replies, reactions and private messages, and the name and avatar shown beside them.',
          'Technical records: your IP address, browser type and the time of each request. We use them to keep the service secure, to limit abuse and to fix errors.',
        ],
      ],
    },
    {
      heading: 'What other people can see',
      body: [
        'Your username, your avatar and what you post in the forum are public. Your email address is never shown to other members. Your answers, your code and your tutor chats are private to you.',
      ],
    },
    {
      heading: 'Cookies and browser storage',
      body: [
        'We set the cookies needed to keep you signed in and to protect forms against forgery. Your browser also stores your colour theme and your place in a lesson. We do not use advertising cookies and we do not sell or share your information for advertising.',
      ],
    },
    {
      heading: 'Who receives your information',
      body: [
        'We send information to other companies only so that they can provide part of the service:',
        [
          'AI tutor: your tutor messages, with the card and code they are about, go to OpenRouter, which passes them to an AI model provider to write the answer. We do not send your name or email address with them. Do not put personal details in a tutor message.',
          'Hosting: the servers and the database are run by our hosting provider.',
          'Email: account emails are sent through an email delivery provider.',
          'Error reports: when something breaks, a report with technical details may go to an error-monitoring service.',
          'Fonts: pages load their typefaces from Google Fonts, which receives your IP address when it serves them.',
        ],
        'Some of these companies are outside the country you live in. We may also disclose information when the law requires it.',
        'Stripe, our payment processor, receives your email address and your payment details when you subscribe. We never see or store your card number.',
        'If you delete your account, Stripe keeps its record of your past payments and invoices, as tax law requires.',
      ],
    },
    {
      heading: 'How long we keep it',
      body: [
        [
          'Tutor chats are deleted after 90 days.',
          'Your account, profile and learning record are kept for as long as you have an account.',
          'When your account is deleted, your personal details are removed. Forum posts you wrote stay, shown as written by a deleted user, so that conversations still make sense.',
          'Technical records are kept for a limited time and then deleted.',
        ],
      ],
    },
    {
      heading: 'Your choices and rights',
      body: [
        `You can change your profile at any time. You can ask us for a copy of your information, ask us to correct it, or ask us to delete your account, by writing to ${CONTACT}. Depending on where you live, you may also have the right to complain to your data protection authority.`,
      ],
    },
    {
      heading: 'Children',
      body: [
        'Learning Studio is not meant for children under 13. If you are under the age at which you can agree to this policy on your own where you live, ask a parent or guardian to read it and agree for you.',
      ],
    },
    {
      heading: 'Security',
      body: [
        'Connections to the service are encrypted, passwords are hashed, and the code you run is isolated from other learners and from our systems. No service can promise perfect security; if a breach affects your information we will tell you.',
      ],
    },
    {
      heading: 'Changes to this policy',
      body: [
        'When we change this policy we will change the version date below. If the change is important we will tell you by email or on the site before it takes effect.',
      ],
    },
  ],
}

const terms: LegalDocument = {
  title: 'Terms of Service',
  version: '2026-12-07',
  intro: 'These terms are the agreement between you and Learning Studio. By creating an account or using the service you accept them.',
  sections: [
    {
      heading: 'Who we are',
      body: [`Learning Studio is run by ${OPERATOR}.`, `Contact: ${CONTACT}`],
    },
    {
      heading: 'Your account',
      body: [
        'You need an account for course work, exercises and the playground. Give a real email address, keep your password to yourself, and tell us if you think someone else has used your account. One person per account. You must be at least 13.',
      ],
    },
    {
      heading: 'Free trial and paid access',
      body: [
        'A new account starts with a three-day free trial. After the trial, course work needs a paid subscription. The price, what it covers and how to cancel are shown to you before you pay, and those details form part of these terms.',
        'Payments are processed by Stripe.',
      ],
    },
    {
      heading: 'Acceptable use',
      body: [
        'You agree not to:',
        [
          'try to break out of the code sandbox, attack the service or other people from it, mine cryptocurrency, or use it to send spam;',
          'disrupt the service, get around rate limits, or access accounts or data that are not yours;',
          'post anything unlawful, harassing, hateful or sexually explicit, or anything that infringes someone else’s rights;',
          'copy the course material in bulk or resell it.',
        ],
        'We may remove content and suspend or close accounts that break these rules.',
      ],
    },
    {
      heading: 'Your content',
      body: [
        'The code you write and what you post remain yours. You give us permission to store, run and display them as needed to provide the service; for forum posts, that includes showing them publicly and keeping them, without your name, after you leave.',
      ],
    },
    {
      heading: 'Our content',
      body: [
        'The lessons, exercises, artwork and software belong to Learning Studio or its licensors. You may use them for your own learning. You may not republish or sell them.',
      ],
    },
    {
      heading: 'The AI tutor',
      body: [
        'The tutor’s answers are written by an AI model. They can be wrong. Treat them as help with learning, test the code before you rely on it, and do not send the tutor personal or confidential information.',
      ],
    },
    {
      heading: 'The mobile app',
      body: ['These terms also apply when you use Learning Studio through its mobile app. The app store’s own terms apply as well.'],
    },
    {
      heading: 'Availability and changes',
      body: [
        'We work to keep the service running but do not promise that it will always be available or free of errors. We may change, add or remove features. The service is for learning; it does not award accredited qualifications.',
      ],
    },
    {
      heading: 'Liability',
      body: [
        'The service is provided as it is. To the extent the law allows, we are not liable for indirect or consequential loss, or for loss of data or profit, arising from your use of it. Nothing in these terms limits rights that the law says cannot be limited.',
      ],
    },
    {
      heading: 'Ending your account',
      body: [
        `You can stop using the service at any time and ask us to delete your account by writing to ${CONTACT}. We may suspend or close an account that breaks these terms.`,
      ],
    },
    {
      heading: 'Changes to these terms',
      body: [
        'When we change these terms we will change the version date below. If the change is important we will tell you before it takes effect. If you keep using the service after that, you accept the new terms.',
      ],
    },
  ],
}

export const LEGAL: Record<LegalDoc, LegalDocument> = { privacy, terms }
