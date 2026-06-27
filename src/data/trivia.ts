/**
 * Common-knowledge trivia dataset for the `trivia` quiz capability. Questions and
 * answers are FACTS (not copyrightable). `imagePrompt` drives the AI-generated
 * answer image (scripts/generate-trivia-images.ts → public/quiz/trivia/<slug>.jpg),
 * shown on reveal. `difficulty` tiers EASY→IMPOSSIBLE.
 */
import type { Difficulty } from "@/remotion/quizTypes";

export interface TriviaItem {
  slug: string;
  question: string;
  answer: string;
  difficulty: Difficulty;
  imagePrompt: string;
}

export const TRIVIA: TriviaItem[] = [
  // EASY
  { slug: "paris", question: "What is the capital of France?", answer: "Paris", difficulty: "EASY", imagePrompt: "the Eiffel Tower in Paris on a clear day, iconic, photographic, vibrant" },
  { slug: "lion", question: "Which animal is known as the King of the Jungle?", answer: "The Lion", difficulty: "EASY", imagePrompt: "a majestic male lion with a full mane on the savanna, golden light, photographic close-up" },
  { slug: "jupiter", question: "What is the largest planet in our solar system?", answer: "Jupiter", difficulty: "EASY", imagePrompt: "the planet Jupiter with its great red spot and swirling bands, deep space, photographic" },
  { slug: "giraffe", question: "What is the tallest animal on Earth?", answer: "The Giraffe", difficulty: "EASY", imagePrompt: "a tall giraffe in the African savanna against a blue sky, photographic" },
  { slug: "sun", question: "What star sits at the centre of our solar system?", answer: "The Sun", difficulty: "EASY", imagePrompt: "the blazing sun in space with solar flares, photographic, dramatic" },
  // MEDIUM
  { slug: "egypt", question: "Which country is home to the Great Pyramids of Giza?", answer: "Egypt", difficulty: "MEDIUM", imagePrompt: "the Great Pyramids of Giza at sunset, desert, photographic, iconic" },
  { slug: "mars", question: "Which planet is known as the Red Planet?", answer: "Mars", difficulty: "MEDIUM", imagePrompt: "the red planet Mars, rusty surface and thin atmosphere, deep space, photographic" },
  { slug: "pacific", question: "What is the largest ocean on Earth?", answer: "The Pacific Ocean", difficulty: "MEDIUM", imagePrompt: "vast deep blue ocean from above with rolling waves, aerial, photographic" },
  { slug: "japan", question: "Which country is famous for Mount Fuji and cherry blossoms?", answer: "Japan", difficulty: "MEDIUM", imagePrompt: "Mount Fuji with pink cherry blossoms in the foreground, clear sky, photographic, iconic" },
  { slug: "diamond", question: "What is the hardest natural material on Earth?", answer: "Diamond", difficulty: "MEDIUM", imagePrompt: "a brilliant cut sparkling diamond, macro, dramatic lighting, photographic" },
  // HARD
  { slug: "canberra", question: "What is the capital city of Australia?", answer: "Canberra", difficulty: "HARD", imagePrompt: "Canberra Australia cityscape with Parliament House and the lake, aerial, photographic" },
  { slug: "kilimanjaro", question: "What is the highest mountain in Africa?", answer: "Mount Kilimanjaro", difficulty: "HARD", imagePrompt: "snow-capped Mount Kilimanjaro rising above the savanna with acacia trees, photographic" },
  { slug: "nile", question: "What is the longest river in the world?", answer: "The Nile", difficulty: "HARD", imagePrompt: "the Nile river winding through green banks and desert, aerial, photographic" },
  { slug: "petra", question: "Which ancient city in Jordan is carved into rose-red rock?", answer: "Petra", difficulty: "HARD", imagePrompt: "the Treasury facade of Petra Jordan carved into red sandstone cliff, photographic, iconic" },
  { slug: "mercury", question: "What is the smallest planet in our solar system?", answer: "Mercury", difficulty: "HARD", imagePrompt: "the planet Mercury, cratered grey surface, deep space, photographic" },
  // IMPOSSIBLE
  { slug: "astana", question: "What is the capital of Kazakhstan?", answer: "Astana", difficulty: "IMPOSSIBLE", imagePrompt: "the futuristic skyline of Astana Kazakhstan with modern towers, photographic" },
  { slug: "sahara", question: "What is the largest hot desert in the world?", answer: "The Sahara", difficulty: "IMPOSSIBLE", imagePrompt: "rolling golden sand dunes of the Sahara desert under a blue sky, photographic" },
  { slug: "christ-the-redeemer", question: "Which giant statue overlooks Rio de Janeiro?", answer: "Christ the Redeemer", difficulty: "IMPOSSIBLE", imagePrompt: "the Christ the Redeemer statue overlooking Rio de Janeiro at sunrise, aerial, photographic, iconic" },
  { slug: "angel-falls", question: "What is the world's tallest waterfall?", answer: "Angel Falls", difficulty: "IMPOSSIBLE", imagePrompt: "Angel Falls in Venezuela, a towering waterfall down a sheer cliff in misty jungle, photographic" },
  { slug: "vatican-city", question: "What is the smallest country in the world?", answer: "Vatican City", difficulty: "IMPOSSIBLE", imagePrompt: "St Peter's Basilica and square in Vatican City, aerial, photographic, iconic" },
];
