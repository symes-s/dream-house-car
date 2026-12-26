/**
 * Design Studio question chains.
 *
 * Each THREAD is a short conversation about one part of the game. Every step
 * can see her earlier answers in that thread, so questions build on her words:
 *
 *   "What should we call your car?"          -> "Rocket Mansion"
 *   "What can the Rocket Mansion do?"        -> "Fly to space"
 *   "In space, what do you find?"            -> "Moon bunnies"
 *   Doodle: "You invented the Rocket Mansion! It flies to space and finds moon bunnies!"
 *
 * Choices can branch: a step looks at an earlier answer and picks different
 * follow-up choices. Free answers (voice / typing) flow straight into the next question.
 *
 * Used when AI is off, and as the fallback when AI is on but unavailable.
 */
export type Choice = { emoji: string; label: string };
export type Question = { topic: string; ask: string; choices: Choice[]; photo?: boolean };
/** Her answers so far in this thread, by step id (plain words, no emoji). */
export type Ctx = Record<string, string>;
export type Thread = {
  id: string;
  emoji: string;
  topic: string;
  steps: { id: string; ask: (a: Ctx) => string; choices: (a: Ctx) => Choice[]; photo?: boolean }[];
  recap: (a: Ctx) => string;
};

const c = (emoji: string, label: string): Choice => ({ emoji, label });
/** "A jetpack" -> "jetpack", "Wings" -> "wings" (for use mid-sentence) */
const noun = (s = '') => s.replace(/^(a|an|the)\s+/i, '').replace(/^\w/, (m) => m.toLowerCase());
/** Branch helper: pick choices by keyword in an earlier answer. */
const branch = (answer: string | undefined, table: [RegExp, Choice[]][], fallback: Choice[]) =>
  table.find(([re]) => re.test(answer ?? ''))?.[1] ?? fallback;

const later: Choice[] = [c('🎨', 'Drawing it now!'), c('⏰', 'I will draw it later')];

export const threads: Thread[] = [
  {
    id: 'car',
    emoji: '🚗',
    topic: 'The Car',
    steps: [
      {
        id: 'name',
        ask: () => 'What should we call your Dream House Car?',
        choices: () => [c('✨', 'Sparkle Cruiser'), c('🏰', 'Castle on Wheels'), c('🚀', 'Rocket Mansion'), c('🍭', 'Candy Car')],
      },
      {
        id: 'power',
        ask: (a) => `The ${a.name}! What is the most amazing thing the ${a.name} can do?`,
        choices: () => [c('🚀', 'Fly to space'), c('🐠', 'Swim underwater'), c('🤏', 'Shrink teeny tiny'), c('🫥', 'Turn invisible')],
      },
      {
        id: 'there',
        ask: (a) =>
          /space/i.test(a.power) ? `Whoa, the ${a.name} zooms into space! What do you find up there?`
          : /water|swim/i.test(a.power) ? `Splash! Deep under the sea, who swims up to say hello?`
          : /tiny|shrink/i.test(a.power) ? `It is teeny tiny now! Where do you drive?`
          : /invisible/i.test(a.power) ? `Nobody can see the ${a.name}! Who do you sneak up on?`
          : `"${a.power}"! That is so cool. What button do you press to make it happen?`,
        choices: (a) =>
          branch(a.power, [
            [/space/i, [c('🍬', 'A candy planet'), c('🐰', 'Moon bunnies'), c('⭐', 'A star you can ride'), c('👽', 'An alien hot tub')]],
            [/water|swim/i, [c('🧜‍♀️', 'A mermaid'), c('🐬', 'A dolphin taxi'), c('🐙', 'A giant friendly octopus'), c('🐟', 'Singing fish')]],
            [/tiny|shrink/i, [c('🌸', 'Inside a flower'), c('🏠', 'Into a dollhouse'), c('🐞', 'Onto a ladybug'), c('🛋️', 'Under the couch')]],
            [/invisible/i, [c('👨', 'My dad'), c('🐶', 'The dog'), c('🦖', 'A sleepy dinosaur'), c('🎂', 'A birthday party')]],
          ], [c('🔴', 'A big red button'), c('🌈', 'A rainbow lever'), c('🗣️', 'I say a magic word'), c('🎵', 'I sing a song')]),
      },
      {
        id: 'draw',
        photo: true,
        ask: (a) => `Can you draw the ${a.name} in your drawing app? Then tap 📷 to add it here!`,
        choices: () => later,
      },
    ],
    recap: (a) => `You invented the ${a.name}! It can ${noun(a.power)}, and you found ${noun(a.there)}!`,
  },
  {
    id: 'flying',
    emoji: '🪽',
    topic: 'Flying',
    steps: [
      {
        id: 'with',
        ask: () => 'When you fly in the game, what are you flying with?',
        choices: () => [c('🪽', 'Wings'), c('🎒', 'A jetpack'), c('🎈', 'Balloons'), c('🫧', 'Giant bubbles')],
      },
      {
        id: 'look',
        ask: (a) => `Ooh, ${noun(a.with)}! What do your ${noun(a.with)} look like?`,
        choices: () => [c('🌈', 'Rainbow'), c('✨', 'Sparkly gold'), c('🌙', 'Glow in the dark'), c('🐆', 'Leopard spots')],
      },
      {
        id: 'flaps',
        ask: (a) => `${a.look} ${noun(a.with)}! How many flaps do you get before you have to land?`,
        choices: () => [c('2️⃣', 'Two'), c('5️⃣', 'Five'), c('🔟', 'Ten'), c('♾️', 'Fly forever!')],
      },
      {
        id: 'oops',
        ask: (a) =>
          /forever/i.test(a.flaps)
            ? `You can fly forever! What is the highest place you fly to?`
            : `Uh oh, your ${noun(a.with)} ran out! What catches you when you fall?`,
        choices: (a) =>
          /forever/i.test(a.flaps)
            ? [c('🌙', 'The moon'), c('🏔️', 'A mountain top'), c('☁️', 'A cloud castle'), c('🌈', 'The top of a rainbow')]
            : [c('🍄', 'A bouncy mushroom'), c('☁️', 'A cloud pillow'), c('🛁', 'The hot tub!'), c('🐦', 'A friendly bird')],
      },
    ],
    recap: (a) => `You fly with ${noun(a.look)} ${noun(a.with)}! You get ${noun(a.flaps)} flaps, and then: ${noun(a.oops)}!`,
  },
  {
    id: 'rooms',
    emoji: '🏠',
    topic: 'Inside the House',
    steps: [
      {
        id: 'room',
        ask: () => 'Let’s go inside the house! What is the BEST room?',
        choices: () => [c('🛝', 'A slide room'), c('🐠', 'An aquarium'), c('🍦', 'An ice cream shop'), c('🎨', 'An art studio')],
      },
      {
        id: 'first',
        ask: (a) => `In the ${noun(a.room)}, what is the first thing you see?`,
        choices: (a) =>
          branch(a.room, [
            [/slide/i, [c('🌀', 'A twisty slide'), c('🫧', 'A slide into the hot tub'), c('🌈', 'A rainbow slide'), c('🕳️', 'A slide to a secret room')]],
            [/aquarium/i, [c('🦈', 'A friendly shark'), c('🐢', 'A sea turtle'), c('🐡', 'A pufferfish'), c('🧜‍♀️', 'A mermaid')]],
            [/ice cream/i, [c('🍓', 'Strawberry mountain'), c('🌈', 'Rainbow sprinkles'), c('🍫', 'A chocolate river'), c('🦄', 'Unicorn flavor')]],
            [/art/i, [c('🖍️', 'Giant crayons'), c('🖼️', 'Pictures that move'), c('🎨', 'Paint you can jump in'), c('✂️', 'A sticker machine')]],
          ], [c('✨', 'Something sparkly'), c('🐱', 'A sleepy cat'), c('🎁', 'A present'), c('🚪', 'A tiny door')]),
      },
      {
        id: 'secret',
        ask: (a) => `Shh! The ${noun(a.room)} has a secret door. Where does it go?`,
        choices: () => [c('🐾', 'A room full of pets'), c('🌃', 'The roof at night'), c('🌊', 'A tunnel under the sea'), c('🎈', 'A balloon room')],
      },
      {
        id: 'password',
        ask: (a) => `To open the door to ${noun(a.secret)}, you need a password. What is it?`,
        choices: () => [c('🍌', 'Banana pajamas'), c('🦄', 'Unicorn sneeze'), c('🥒', 'Pickle party'), c('🤫', 'It’s a secret!')],
      },
    ],
    recap: (a) => `Inside, there is ${noun(a.room)} with ${noun(a.first)}, and a secret door to ${noun(a.secret)}. The password is "${a.password}"!`,
  },
  {
    id: 'world',
    emoji: '🗺️',
    topic: 'The World',
    steps: [
      {
        id: 'place',
        ask: () => 'Where does the Dream House Car drive to?',
        choices: () => [c('🏝️', 'A beach island'), c('☁️', 'Cloud city'), c('🌋', 'A volcano'), c('🍭', 'A candy forest')],
      },
      {
        id: 'blocker',
        ask: (a) => `On the way to ${noun(a.place)}, something is in the way! What is it?`,
        choices: (a) =>
          branch(a.place, [
            [/beach|island/i, [c('🦀', 'Grumpy crabs'), c('🌊', 'Giant waves'), c('🥥', 'Falling coconuts'), c('🏖️', 'A sandcastle wall')]],
            [/cloud/i, [c('⛈️', 'A thunder cloud'), c('🌬️', 'Wind that blows you back'), c('🕊️', 'A flock of birds'), c('🌈', 'A slippery rainbow')]],
            [/volcano/i, [c('🔥', 'Hot lava'), c('🪨', 'Bouncing rocks'), c('💨', 'Steam puffs'), c('🐉', 'A sleepy dragon')]],
            [/candy/i, [c('🍬', 'Sticky gum'), c('🍫', 'A chocolate river'), c('🍭', 'Lollipop trees'), c('🧁', 'A cupcake monster')]],
          ], [c('🧱', 'A big wall'), c('🕳️', 'A deep hole'), c('🌵', 'Spiky cactus'), c('🐌', 'A very slow snail')]),
      },
      {
        id: 'how',
        ask: (a) => `${a.blocker}! How do you get past?`,
        choices: () => [c('🚀', 'Rocket over it'), c('🪽', 'Fly with lots of jumps'), c('🤝', 'Make friends with it'), c('🫧', 'Bubble shield!')],
      },
      {
        id: 'friend',
        ask: (a) => `You made it to ${noun(a.place)}! Someone lives here. Who is it?`,
        choices: () => [c('🐶', 'A talking dog'), c('🧚', 'A tiny fairy'), c('🦖', 'A friendly dinosaur'), c('👽', 'A silly alien')],
      },
    ],
    recap: (a) => `You drive to ${noun(a.place)}, ${noun(a.how)} to get past ${noun(a.blocker)}, and meet ${noun(a.friend)}!`,
  },
  {
    id: 'collect',
    emoji: '💎',
    topic: 'Collecting',
    steps: [
      {
        id: 'thing',
        ask: () => 'In the game, what should you collect instead of stars?',
        choices: () => [c('💎', 'Gems'), c('🧁', 'Cupcakes'), c('🐚', 'Seashells'), c('🌈', 'Tiny rainbows')],
      },
      {
        id: 'why',
        ask: (a) => `Why do you need ${noun(a.thing)}?`,
        choices: () => [c('🚀', 'To fuel the rockets'), c('🛁', 'To fill the hot tub'), c('🎁', 'To give to friends'), c('🏠', 'To build new rooms')],
      },
      {
        id: 'sound',
        ask: (a) => `What sound do ${noun(a.thing)} make when you grab one? Tap 🎤 and say it!`,
        choices: () => [c('🔔', 'Ding!'), c('🎵', 'Bling!'), c('🐸', 'Ribbit!'), c('💋', 'Mwah!')],
      },
      {
        id: 'win',
        ask: (a) => `You collected ALL the ${noun(a.thing)}! What happens?`,
        choices: () => [c('🎆', 'Fireworks'), c('💃', 'A dance party'), c('🏆', 'A giant trophy'), c('🛁', 'Hot tub party!')],
      },
    ],
    recap: (a) => `You collect ${noun(a.thing)} ${noun(a.why)}. They go "${a.sound.replace(/[!.]/g, '')}!", and when you get them all: ${noun(a.win)}!`,
  },
  {
    id: 'architect',
    emoji: '📐',
    topic: 'Architect',
    steps: [
      {
        id: 'room',
        ask: () => 'You are the architect! We build the Dream House Car one room at a time. Which room do we build first?',
        choices: () => [c('🛁', 'A bubble bath room'), c('🐾', 'A pet room'), c('🎢', 'A roller coaster room'), c('🍕', 'A pizza kitchen')],
      },
      {
        id: 'size',
        ask: (a) => `How big is ${noun(a.room)}? When you walk in, you shrink or grow to fit!`,
        choices: () => [c('🐭', 'Teeny tiny, like a mouse hole'), c('🚪', 'Normal size'), c('🏟️', 'GIANT, like a stadium'), c('🪆', 'Tiny outside, huge inside')],
      },
      {
        id: 'best',
        ask: (a) => `${a.size}! What is the very best thing in ${noun(a.room)}?`,
        choices: () => [c('🛝', 'A slide'), c('🧸', 'A giant teddy'), c('🌊', 'A wave pool'), c('🎁', 'A surprise box')],
      },
      {
        id: 'next',
        ask: (a) => `A door opens from ${noun(a.room)}. What room is next door?`,
        choices: () => [c('🛏️', 'A bunk bed room'), c('🌱', 'A secret garden'), c('🎮', 'A game room'), c('🎵', 'A disco')],
      },
    ],
    recap: (a) => `Room one is ${noun(a.room)}. It is ${noun(a.size)}, it has ${noun(a.best)}, and next door is ${noun(a.next)}!`,
  },
  {
    id: 'fixit',
    emoji: '🔧',
    topic: 'Fix It!',
    steps: [
      {
        id: 'breaks',
        ask: () => 'Uh oh! Something on the Dream House Car keeps breaking. What is it?',
        choices: () => [c('🛞', 'A wobbly wheel'), c('🛁', 'The hot tub leaks'), c('🚀', 'The rockets sputter'), c('🪟', 'The windows pop out')],
      },
      {
        id: 'fix',
        ask: (a) => `${a.breaks}! How do you fix it?`,
        choices: () => [c('🩹', 'A giant sticky bandage'), c('🔧', 'A magic wrench'), c('🍯', 'Honey glue'), c('🎵', 'Sing to it')],
      },
      {
        id: 'need',
        ask: (a) => `To use ${noun(a.fix)}, you need to find something first. What is it?`,
        choices: () => [c('⚙️', 'Shiny gears'), c('💎', 'Gems'), c('🔩', 'Golden bolts'), c('🌟', 'Star dust')],
      },
      {
        id: 'helper',
        ask: () => 'Who helps you fix the Dream House Car?',
        choices: () => [c('🐿️', 'A squirrel mechanic'), c('🤖', 'A tiny robot'), c('👵', 'Grandma'), c('🐉', 'A baby dragon')],
      },
    ],
    recap: (a) => `When ${noun(a.breaks)}, you collect ${noun(a.need)} and fix it with ${noun(a.fix)}, and ${noun(a.helper)} helps!`,
  },
  {
    id: 'levels',
    emoji: '🏁',
    topic: 'Levels',
    steps: [
      {
        id: 'danger',
        ask: () => 'Level 1 needs something tricky to jump over! What is it?',
        choices: () => [c('🔥', 'Lava'), c('🌵', 'Spiky cactus'), c('🦀', 'Grumpy crabs'), c('🕳️', 'Super deep holes')],
      },
      {
        id: 'oops',
        ask: (a) => `If you fall in the ${noun(a.danger)}, what happens?`,
        choices: () => [c('🚩', 'Back to the last checkpoint'), c('❤️', 'You lose a heart'), c('🍄', 'You bounce back up'), c('🐦', 'A friend catches you')],
      },
      {
        id: 'hearts',
        ask: (a) =>
          /heart/i.test(a.oops)
            ? 'How many hearts do you get?'
            : 'You can try as many times as you like! What does a checkpoint look like?',
        choices: (a) =>
          /heart/i.test(a.oops)
            ? [c('3️⃣', 'Three'), c('5️⃣', 'Five'), c('🔟', 'Ten'), c('🍰', 'Find more in cakes')]
            : [c('🚩', 'A flag'), c('🔔', 'A bell you ring'), c('🍄', 'A glowing mushroom'), c('🏠', 'A tiny house')],
      },
      {
        id: 'explore',
        ask: () => 'At the end of the level there is a secret 3D place to explore. What is it?',
        choices: () => [c('🏰', 'A tiny castle'), c('🕳️', 'A crystal cave'), c('🌳', 'A tree house'), c('🚇', 'A secret tunnel')],
      },
    ],
    recap: (a) => `Level 1 has ${noun(a.danger)}. If you fall: ${noun(a.oops)}. At the end you explore ${noun(a.explore)}!`,
  },
];

export const cheers = ['Ooh, I LOVE that!', 'That is SO cool!', 'Wow, great idea!', 'Yes! Going in the game!', 'Hee hee, brilliant!', 'Best idea ever!'];
