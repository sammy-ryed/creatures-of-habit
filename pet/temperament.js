// Edit these three traits from 0 (a little) to 1 (a lot). Existing pets keep
// their bonds and past experiences when you change their temperament.
export default {
  sociability: 0.7,
  playfulness: 0.65,
  sensitivity: 0.55,
  // Eligible for an occasional spontaneous reaction after this much quiet.
  // Set to 0 if you want the pet to wait until someone interacts.
  quietMinutes: 18,
  // How many similar care interactions it takes to notice a visitor's routine.
  observationsToRemember: 3,
}
