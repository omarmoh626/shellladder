export default {
  id: 'P07',
  number: 107,
  kind: 'practice',
  label: 'Practice P07',
  title: 'Reading cron schedules',
  objective:
    '`~/schedule.txt` lists six jobs in cron syntax. `~/QUESTION.txt` asks which one starts at a given weekday and time. Work it out by reading the five time fields, then run that job\'s script with the word `check` and submit the confirmation code it prints.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'prac07',
    start: '/home/prac07',
    note: 'Optional practice for levels 21 to 23. Nothing is scheduled for real here: you read the schedule and run the script by hand.',
  },
  commands: ['cat', 'ls', 'sh', 'man'],
  concepts: [
    'A cron line has five time fields: minute, hour, day of month, month, day of week. Then the command.',
    '`*` means every value. `*/15` means every 15th. `8-17` is a range, `1,3,5` is a list. Day of week: 0 or 7 is Sunday, 1 is Monday, 6 is Saturday.',
    'A job runs when all the fields match the current time. (When both day of month and day of week are restricted, cron treats those two as "either". In this exercise they are always `*`.)',
    'Every job here is an ordinary script. Running one by hand shows what cron would run.',
  ],
  docs: [
    { label: 'man 5 crontab', why: 'the five fields and the allowed values' },
    { label: 'man cron', why: 'what the daemon does' },
  ],
  hints: [
    'Read `man 5 crontab` for the order of the fields, then check each of the six lines against the time in `QUESTION.txt`.',
    'Only one line matches both the time and the day of the week. Be careful with `*/N` and with ranges.',
    'When you know which job, run it by its full path with the argument: `jobs/jobN.sh check`.',
  ],
  solution: {
    commands: ['cat QUESTION.txt', 'cat schedule.txt', 'jobs/jobN.sh check   (N is the job whose schedule matches)'],
    text: 'Compare the time in the question with each line\'s minute, hour and weekday fields. Run the matching job with `check`.',
  },
  debrief: {
    why:
      'Cron compares the current minute, hour, day of month, month and weekday with each line; the job starts only when every field matches. Steps (`*/20`) count from the start of the range, lists (`1,3,5`) and ranges (`1-5`) may be combined. The other five scripts print their own codes, which are not the one you are asked about.',
    breakdown: [
      { part: '*/15 8-17 * * 1-5', meaning: 'every 15th minute (0, 15, 30, 45) of the hours 8 to 17, Monday to Friday.' },
      { part: '30 2 * * 0', meaning: 'at 02:30 on Sunday.' },
      { part: '0 */6 * * *', meaning: 'at minute 0 of every 6th hour (0, 6, 12, 18), every day.' },
      { part: 'jobs/job1.sh check', meaning: 'run the script by its path, passing the word `check` as its first argument.' },
    ],
    mistakes: [
      { attempt: 'jobs/job1.sh', error: 'usage: ',
        meaning: 'The script only prints a code when it is called with `check`. Without an argument it prints how it is used.' },
      { attempt: 'job1.sh check', error: 'job1.sh: command not found',
        meaning: 'The shell only looks in the directories of `$PATH`, not in the current directory or in `jobs`. Give the path: `jobs/job1.sh check`.' },
    ],
    alternatives: [
      'for j in jobs/*.sh; do echo "$j"; done: list the jobs, then compare each line by hand.',
      'Running all six scripts gives six codes, but only one is right: guessing costs you nothing here, yet reading the schedule is the skill.',
    ],
    realWorld: 'Cron lines are read by humans more often than they are written. A wrong field makes a job run at the wrong time or never.',
    defensive: 'Review scheduled jobs regularly: who owns them, where the script lives and who can write to it. A root job that runs a writable script is a privilege escalation.',
    question: 'What is the difference between `0 */6 * * *` and `*/6 * * * *`?',
  },
};
