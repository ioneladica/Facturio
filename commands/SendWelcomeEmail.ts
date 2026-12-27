export const EMAIL_QUEUE = "commands.email";

// O cerere de a face ceva, de aceea numele este la imperativ.
// Conține doar ce îi trebuie Workerului, niciodată parola.
export type SendWelcomeEmail = {
  userId: string;
  name: string;
  email: string;
};
