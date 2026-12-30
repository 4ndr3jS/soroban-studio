export type LessonBlock =
  | { type: 'paragraph'; text: string }
  | { type: 'bullets'; items: string[] }
  | { type: 'callout'; tone: 'gold' | 'accent' | 'green'; title: string; text: string }
  | { type: 'pairs'; title: string; subtitle?: string; pairs: Array<[string, string]> };

export interface LessonDemo {
  label: string;
  expression: string;
}

export interface LessonPractice {
  target: number;
  prompt: string;
  hint: string;
}

export interface Lesson {
  id: string;
  number: number;
  kicker: string;
  title: string;
  summary: string;
  minutes: number;
  blocks: LessonBlock[];
  demos: LessonDemo[];
  practice: LessonPractice;
  showGuides?: boolean;
}

export const LESSONS: readonly Lesson[] = [
  {
    id: 'anatomy',
    number: 1,
    kicker: 'Foundations',
    title: 'Meet the soroban',
    summary: 'One upper bead, four lower beads, and a bar that decides what counts.',
    minutes: 3,
    showGuides: true,
    blocks: [
      {
        type: 'paragraph',
        text: 'A Japanese soroban is a decimal machine. Each vertical rod is one place value: units on the right, then tens, hundreds, and so on. This board has thirteen rods, so it can hold numbers up to 9,999,999,999,999.',
      },
      {
        type: 'bullets',
        items: [
          'Upper bead — one bead worth 5.',
          'Lower beads — four beads worth 1 each.',
          'Reckoning bar — beads count only while they touch it.',
          'Rods — each rod reads as one digit from 0 to 9.',
        ],
      },
      {
        type: 'callout',
        tone: 'gold',
        title: 'The only rule that matters',
        text: 'A bead is active when it touches the reckoning bar. Away from the bar it is worth zero. The beads never lie: their positions are the number.',
      },
      {
        type: 'paragraph',
        text: 'Watch the upper bead slide down for 5, then switch to Try it yourself and make 8 on the units rod.',
      },
    ],
    demos: [
      { label: 'Upper bead · 5', expression: '5' },
      { label: 'Lower beads · 3', expression: '3' },
    ],
    practice: {
      target: 8,
      prompt: 'Make 8 on the units rod.',
      hint: 'Bring the upper bead to the bar for 5, then raise three lower beads for 3.',
    },
  },
  {
    id: 'digits',
    number: 2,
    kicker: 'Digits',
    title: 'Zero to nine, one picture each',
    summary: 'Every digit has exactly one bead pattern. Learn to see the picture instead of counting beads.',
    minutes: 4,
    blocks: [
      {
        type: 'paragraph',
        text: 'On one rod, the upper bead supplies 5 and the lower beads supply 0 to 4. That gives exactly ten combinations — one for every decimal digit.',
      },
      {
        type: 'bullets',
        items: [
          '0–4: only lower beads are active, from none up to all four.',
          '5: only the upper bead touches the bar.',
          '6–9: the upper bead plus 1, 2, 3, or 4 lower beads.',
        ],
      },
      {
        type: 'callout',
        tone: 'gold',
        title: 'Read the upper bead first',
        text: 'If the upper bead sits at the bar, start at 5 and add the lower beads. If it sits away, just read the lower beads.',
      },
      {
        type: 'paragraph',
        text: 'Watch 3, 5, 7, and 9. Notice that 7 is not seven movements — it is one upper bead and two lower beads.',
      },
    ],
    demos: [
      { label: '3', expression: '3' },
      { label: '5', expression: '5' },
      { label: '7', expression: '7' },
      { label: '9', expression: '9' },
    ],
    practice: {
      target: 6,
      prompt: 'Make 6 on the units rod.',
      hint: 'Upper bead at the bar for 5, then one lower bead for 1.',
    },
  },
  {
    id: 'place-value',
    number: 3,
    kicker: 'Place value',
    title: 'Reading multi-digit numbers',
    summary: 'Read a soroban from left to right, one rod at a time — just like a written number.',
    minutes: 4,
    blocks: [
      {
        type: 'paragraph',
        text: 'Each rod is worth ten times the rod on its right. The rightmost rod holds units, the next tens, the next hundreds. Brass dots mark the units rod and every third rod after it — thousands, millions, billions, trillions — so long numbers stay easy to scan.',
      },
      {
        type: 'bullets',
        items: [
          'Start at the highest occupied rod, then read rightward.',
          'An empty rod is a zero, and its place must still be counted.',
          'The grouped readout above the frame confirms what the beads say.',
        ],
      },
      {
        type: 'callout',
        tone: 'accent',
        title: 'Example',
        text: '4 on the hundreds rod, an empty tens rod, and 2 on the units rod reads 402 — not “forty-two”.',
      },
    ],
    demos: [
      { label: '46', expression: '46' },
      { label: '308', expression: '308' },
      { label: '2,405', expression: '2405' },
    ],
    practice: {
      target: 402,
      prompt: 'Make 402: four hundreds, zero tens, two units.',
      hint: 'Leave the tens rod completely still — its zero keeps the other digits in their places.',
    },
  },
  {
    id: 'addition',
    number: 4,
    kicker: 'Addition',
    title: 'Adding without carries',
    summary: 'Bring the addend’s beads to the bar, starting with the largest place value.',
    minutes: 4,
    blocks: [
      {
        type: 'paragraph',
        text: 'To add on a soroban, place the first number, then add the second number digit by digit from left to right. When a rod has enough beads for the digit, you simply move them to the bar.',
      },
      {
        type: 'bullets',
        items: [
          'For 1–4, raise that many lower beads.',
          'For 5–9, move the upper bead to the bar for 5, then add the remaining lower beads.',
          'If every rod stays at 9 or below, no carry is needed.',
        ],
      },
      {
        type: 'callout',
        tone: 'green',
        title: 'Try 23 + 15',
        text: 'Tens: 2 + 1 = 3. Units: 3 + 5 → bring the upper bead to the bar, so 3 becomes 8. Result: 38.',
      },
    ],
    demos: [{ label: '23 + 15', expression: '23 + 15' }],
    practice: {
      target: 48,
      prompt: 'Build the total of 12 + 36 on the soroban.',
      hint: 'Tens: 1 + 3 = 4. Units: 2 + 6 = 8 — add 5 with the upper bead and 1 with a lower bead.',
    },
  },
  {
    id: 'subtraction',
    number: 5,
    kicker: 'Subtraction',
    title: 'Subtracting without borrowing',
    summary: 'Take beads away from the bar, largest place value first.',
    minutes: 4,
    blocks: [
      {
        type: 'paragraph',
        text: 'Subtraction runs left to right for the same reason as addition: larger places first. Place the starting number, then subtract the digits of the second number one rod at a time.',
      },
      {
        type: 'bullets',
        items: [
          'Subtract 1–4 by pushing that many active lower beads away from the bar.',
          'Subtract 5 by lifting the upper bead away.',
          'Subtract 6–9 by lifting the upper bead and pushing 1–4 lower beads down.',
        ],
      },
      {
        type: 'callout',
        tone: 'green',
        title: 'Try 48 − 15',
        text: 'Tens: 4 − 1 = 3. Units: 8 − 5 = 3 by lifting the upper bead. Result: 33.',
      },
    ],
    demos: [{ label: '48 − 15', expression: '48 - 15' }],
    practice: {
      target: 25,
      prompt: 'Build the result of 67 − 42.',
      hint: 'Tens: 6 − 4 = 2. Units: 7 − 2 = 5.',
    },
  },
  {
    id: 'complements',
    number: 6,
    kicker: 'Complements',
    title: 'Friends of 5 and friends of 10',
    summary: 'Two complement families let you add or subtract digits that do not fit on a single rod.',
    minutes: 6,
    blocks: [
      {
        type: 'paragraph',
        text: 'There are only four lower beads, so a rod cannot move five of them to the bar. When a digit needs more than a rod can give directly, trade with the upper bead (5) or with the next rod to the left (10).',
      },
      {
        type: 'pairs',
        title: 'Friends of 5',
        subtitle: 'Pairs that make 5',
        pairs: [
          ['1', '4'],
          ['2', '3'],
          ['3', '2'],
          ['4', '1'],
        ],
      },
      {
        type: 'pairs',
        title: 'Friends of 10',
        subtitle: 'Pairs that make 10',
        pairs: [
          ['1', '9'],
          ['2', '8'],
          ['3', '7'],
          ['4', '6'],
          ['5', '5'],
          ['6', '4'],
          ['7', '3'],
          ['8', '2'],
          ['9', '1'],
        ],
      },
      {
        type: 'callout',
        tone: 'gold',
        title: 'The pattern',
        text: 'To add 3 when lower beads are short, add 5 and take away 2. To subtract 3, take away 5 and give back 2. The two numbers always add to 5.',
      },
      {
        type: 'callout',
        tone: 'accent',
        title: 'Friends of 10',
        text: 'When a sum crosses ten, subtract the addend’s friend of 10 first, then carry 1 to the next rod. Adding 8? Subtract 2, carry 1.',
      },
    ],
    demos: [
      { label: 'Friend of 5 · 4 + 3', expression: '4 + 3' },
      { label: 'Friend of 10 · 8 + 7', expression: '8 + 7' },
    ],
    practice: {
      target: 7,
      prompt: 'Build 3 + 4 using a friend of 5.',
      hint: 'The friend of 5 for 4 is 1: from 3, drop the upper bead and push one lower bead away — 3 + 5 − 1 = 7.',
    },
  },
  {
    id: 'carrying',
    number: 7,
    kicker: 'Carrying',
    title: 'When a rod crosses ten',
    summary: 'Subtract the complement, then send one ten to the next rod on the left.',
    minutes: 6,
    blocks: [
      {
        type: 'paragraph',
        text: 'A rod holds at most 9. When a column adds to 10 or more, you cannot add the whole digit there. Subtract the addend’s friend of 10 instead, then carry 1 into the next rod on the left.',
      },
      {
        type: 'bullets',
        items: [
          '7 + 6: the friend of 10 for 6 is 4. Do 7 − 4 = 3, then carry 1 to the tens rod.',
          'Carrying into a 4 uses a friend of 5: 4 + 1 = 5 becomes add 5, take away 4.',
          'Carrying into a 9 clears that rod to 0 and carries on to the next rod.',
        ],
      },
      {
        type: 'callout',
        tone: 'accent',
        title: '27 + 16',
        text: 'Tens: 2 + 1 = 3. Units: 7 + 6 → subtract 4 so 7 becomes 3, then carry 1 so tens becomes 4. Result: 43.',
      },
      {
        type: 'callout',
        tone: 'gold',
        title: 'Why it works',
        text: 'Adding 6 is the same as adding 10 and subtracting 4. The complement step removes the 4; the carry adds the 10.',
      },
    ],
    demos: [
      { label: '27 + 16', expression: '27 + 16' },
      { label: '99 + 1', expression: '99 + 1' },
    ],
    practice: {
      target: 64,
      prompt: 'Build 38 + 26 on the soroban.',
      hint: 'Tens first: 3 + 2 = 5. Units: 8 + 6 = 14 — subtract 4 (8 → 4), then carry 1 into tens (5 → 6).',
    },
  },
  {
    id: 'borrowing',
    number: 8,
    kicker: 'Borrowing',
    title: 'When a rod needs more',
    summary: 'Borrow one ten from the left, then add back the complement on the current rod.',
    minutes: 6,
    blocks: [
      {
        type: 'paragraph',
        text: 'If a rod does not have enough beads to subtract a digit, borrow 1 from the next rod to the left. That borrowed ten is worth ten on the current rod, so add back the digit’s friend of 10.',
      },
      {
        type: 'bullets',
        items: [
          '6’s friend of 10 is 4: borrow 1 ten, then add 4 to the units rod.',
          'Borrowing from a bare 5 uses a friend of 5: 5 − 1 = 4 becomes lift 5, raise 4.',
          'Borrowing across a zero turns that zero into 9 as the ten passes through.',
        ],
      },
      {
        type: 'callout',
        tone: 'accent',
        title: '43 − 16',
        text: 'Tens: 4 − 1 = 3. Units cannot do 3 − 6, so borrow 1 from tens (3 → 2) and add 4: 3 + 4 = 7. Result: 27.',
      },
      {
        type: 'callout',
        tone: 'gold',
        title: 'Across zero · 100 − 1',
        text: 'Borrow from hundreds: 1 → 0, tens 0 → 9, units 0 + 9 = 9. Result: 099, which reads 99.',
      },
    ],
    demos: [
      { label: '43 − 16', expression: '43 - 16' },
      { label: '100 − 1', expression: '100 - 1' },
    ],
    practice: {
      target: 36,
      prompt: 'Build 52 − 16 on the soroban.',
      hint: 'Tens: 5 − 1 = 4. Units: 2 − 6 needs a borrow. Borrow 1 from tens (4 → 3) and add 4: 2 + 4 = 6.',
    },
  },
  {
    id: 'speed',
    number: 9,
    kicker: 'Speed',
    title: 'From beads to mental image',
    summary: 'Flash Anzan begins when the bead picture moves from your eyes into your mind.',
    minutes: 5,
    blocks: [
      {
        type: 'paragraph',
        text: 'Speed comes from recognition, not rushing. Each digit becomes one bead picture; each complement becomes one reflex. Once the hand knows the move, the image can run without the hand.',
      },
      {
        type: 'bullets',
        items: [
          'Read left to right and keep a steady inner rhythm.',
          'Chunk digits in pairs or threes instead of naming each bead.',
          'See the complement and the carry as one move, not two separate sums.',
          'Short daily sessions beat rare long ones — shrink the flash time gradually.',
        ],
      },
      {
        type: 'callout',
        tone: 'gold',
        title: 'Your next step',
        text: 'Open Flash Anzan in Challenge mode to test your mental image. If a number slips away, switch to Demo mode and watch the beads solve it with you.',
      },
      {
        type: 'callout',
        tone: 'accent',
        title: 'A simple ladder',
        text: 'Comfortable at 1 digit in 900 ms? Move to 3 digits at 550 ms, then 5 digits at 450 ms. Master level is 7 digits at 350 ms.',
      },
    ],
    demos: [{ label: '48 + 26', expression: '48 + 26' }],
    practice: {
      target: 74,
      prompt: 'Watch 48 + 26 once, then build the result from memory.',
      hint: 'Tens: 4 + 2 = 6. Units: 8 + 6 → subtract 4 (8 → 4), then carry 1 into tens (6 → 7).',
    },
  },
];

export function getLesson(id: string): Lesson {
  return LESSONS.find((lesson) => lesson.id === id) ?? LESSONS[0];
}

export function nextLessonId(id: string): string | null {
  const index = LESSONS.findIndex((lesson) => lesson.id === id);
  if (index < 0 || index + 1 >= LESSONS.length) return null;
  return LESSONS[index + 1].id;
}

export function previousLessonId(id: string): string | null {
  const index = LESSONS.findIndex((lesson) => lesson.id === id);
  if (index <= 0) return null;
  return LESSONS[index - 1].id;
}
