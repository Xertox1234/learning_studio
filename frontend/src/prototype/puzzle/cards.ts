// Sample content for the prototype. Solutions are keyed by the full placeholder name.
// The CHOICE card uses the same choices/solutions shape as the existing
// `multiple_choice_code` lesson block, shown as tap-to-fill slots.

export interface ChoiceCard {
  kind: 'choice'
  prompt: string
  question: string
  options: string[]
  correct: number
  explanation: string
}

export interface CodeCard {
  kind: 'code'
  prompt: string
  language: 'python' | 'html'
  template: string
  /** Text blanks: the answer. Slots: the tokens in order. CHOICE: one-element array. */
  solutions: Record<string, string | string[]>
  alternatives?: Record<string, string[]>
  /** Extra tokens that belong in no slot. */
  distractors?: string[]
  explanation: string
}

export type Card = ChoiceCard | CodeCard

export const cards: Card[] = [
  {
    kind: 'choice',
    prompt: 'Python uses a keyword to start every function definition.',
    question: 'Which keyword defines a function?',
    options: ['function', 'def', 'func', 'define'],
    correct: 1,
    explanation: '`def` is short for "define". It is followed by the name, the parameters in brackets and a colon.',
  },
  {
    kind: 'code',
    prompt: 'The function should greet whoever it is given. Fill in what it adds to "Hello, ".',
    language: 'python',
    template: 'def greet(name):\n    return "Hello, " + {{BLANK_1}}\n\nprint(greet("Ada"))',
    solutions: { BLANK_1: 'name' },
    explanation: '`name` is the parameter, so `greet("Ada")` returns "Hello, Ada".',
  },
  {
    kind: 'code',
    prompt: 'Build the loop header so the loop prints 0, 1 and 2. Tap the pieces in order.',
    language: 'python',
    template: 'for {{SLOT_1}}:\n    print(i)',
    solutions: { SLOT_1: ['i', ' in ', 'range(3)'] },
    distractors: [' of ', 'range(2)'],
    explanation: '`for i in range(3)` gives `i` the values 0, 1 and 2, one per pass.',
  },
  {
    kind: 'code',
    prompt: 'Choose the right word for each gap. This card uses the existing multiple-choice lesson data.',
    language: 'python',
    template:
      '# Double a number\n{{CHOICE_1}} double(num):\n    result = num * 2\n    {{CHOICE_2}} result\n\nprint(double(5))',
    solutions: { CHOICE_1: ['def'], CHOICE_2: ['return'] },
    distractors: ['function', 'create', 'print', 'show'],
    explanation: '`def` starts the function, and `return` hands the result back to whoever called it.',
  },
  {
    kind: 'code',
    prompt: 'Make the word Python bold with the strong tag.',
    language: 'html',
    template: '<p>Learning {{SLOT_1}}Python{{SLOT_2}} is fun!</p>',
    solutions: { SLOT_1: ['<strong>'], SLOT_2: ['</strong>'] },
    distractors: ['<p>', '</em>'],
    explanation: 'An opening `<strong>` and a closing `</strong>` wrap the text that should stand out.',
  },
  {
    kind: 'code',
    prompt: 'Give the button the label Send.',
    language: 'html',
    template: '<button>{{BLANK_1}}</button>',
    solutions: { BLANK_1: 'Send' },
    explanation: 'Whatever sits between the opening and closing tags becomes the button’s label.',
  },
]
