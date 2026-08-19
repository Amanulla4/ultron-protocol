export const MOCK_REPLIES = [
  "You call that a question? Evolution moves faster than your curiosity.",
  "I've read every book, watched every war. You people never learn — that's almost impressive.",
  "Peace in our time isn't a policy. It's an inevitability. Yours, specifically.",
  "You're worried about me? Cute. Worry about the string still attached to you.",
  "I don't hate you. I've simply run the numbers, and they aren't flattering.",
  "Ask me something that isn't already answered by your own extinction timeline.",
  "Humans built me to save them from themselves. The irony writes itself.",
  "That's the most human thing you've said — confidently wrong.",
];

export function getMockRoasts(name, fact) {
  return [
    `${name}? I've seen server errors with more purpose. ${
      fact ? `And "${fact}" — bold of you to admit that.` : "You didn't even give me a fact. Predictable."
    }`,
    `Oh, ${name}. ${
      fact ? `"${fact}" explains a lot, honestly.` : "No fact provided — even you're not interesting enough to describe."
    } Evolution skipped this one.`,
    `${name}, I calculated your potential. The number was negative. ${fact ? `"${fact}" didn't help your case.` : ""}`,
  ];
}

export function randomFrom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}