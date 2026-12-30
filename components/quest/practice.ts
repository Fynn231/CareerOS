type Challenge = {
  question: string;
  choices: [string, string];
  answer: 0 | 1;
  explanation: string;
  exercise: string;
};

// These cases teach one decision. They never supply profile evidence.
export const challenges: Readonly<Partial<Record<string, Challenge>>> = {
  'cloud-warden': {
    question: 'A new release doubles errors for the first 5% of users. What do you do first?',
    choices: ['Finish the rollout to get a larger sample', 'Pause the rollout and compare with the previous version'],
    answer: 1,
    explanation: 'The previous version gives you a baseline. Pausing limits exposure while you check whether to roll back.',
    exercise: 'Sketch a release checklist with one stop condition and a way to verify recovery.',
  },
  'signal-reader': {
    question: 'Average wait time fell from 12 minutes to 8. One in five tickets has no end time. Can you report a faster queue?',
    choices: ['Check which tickets were left out', 'Report a 33% improvement'],
    answer: 0,
    explanation: 'Slow tickets may still be open. Counting only closed tickets can make a struggling queue look faster.',
    exercise: 'Make a five-row example. Show the closed-ticket average beside the number still open.',
  },
  'security-keeper': {
    question: 'A sign-in alert shows two distant cities ten minutes apart. What belongs in your first incident note?',
    choices: ['A confirmed account takeover', 'The timestamps, locations and what still needs checking'],
    answer: 1,
    explanation: 'The locations are clues. A network relay can change the apparent location, so the alert alone cannot confirm a takeover.',
    exercise: 'Write a three-line timeline and name the next record you would request.',
  },
  'product-scout': {
    question: 'Support tickets doubled after a launch. Active accounts tripled. Which comparison helps you judge the change?',
    choices: ['Tickets per active account over equal periods', 'The two raw ticket counts alone'],
    answer: 0,
    explanation: 'The support team has more work even if each account needs less help. The rate and total answer different questions.',
    exercise: 'Write a launch update with both numbers and one question the data leaves open.',
  },
  'platform-compass': {
    question: 'An import times out, then a retry creates duplicate orders. What should the acceptance test check?',
    choices: ['A retry returns a success message', 'Sending the same order twice leaves one order'],
    answer: 1,
    explanation: 'A successful response can hide a duplicate. Check the stored result after both attempts.',
    exercise: 'Write the starting state, the two requests and the final order count.',
  },
  'orbital-backend': {
    question: 'Two people try to reserve the last seat at once. Which design protects the booking?',
    choices: ['Claim the seat in one conditional database write', 'Read availability and then save each reservation separately'],
    answer: 0,
    explanation: 'Both readers can see an empty seat. A conditional write lets only one claim succeed.',
    exercise: 'Draw both requests on a timeline and show how the second caller learns the seat is taken.',
  },
  'orbital-platform': {
    question: 'A service is healthy after a restart, but its backlog keeps growing. What would show real recovery?',
    choices: ['A green process health check', 'Completed work overtakes incoming work and the oldest item gets younger'],
    answer: 1,
    explanation: 'A running process can still fall behind. Check throughput and wait time together.',
    exercise: 'Sketch a recovery chart and label the moment the backlog starts shrinking.',
  },
};
