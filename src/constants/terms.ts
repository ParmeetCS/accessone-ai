/**
 * Terms & Conditions shown during onboarding. Bump TERMS_VERSION (constants/disabilities.ts)
 * whenever this text changes so a new signed consent is collected.
 * NOTE: template text — have it reviewed by a legal professional before public release.
 */
export const TERMS_SECTIONS: { title: string; body: string }[] = [
  {
    title: '1. What AccessOne AI is',
    body:
      'AccessOne AI is an assistive tool for persons with disabilities. It reads text aloud, describes surroundings, gives walking guidance, captions speech and translates to and from sign language. It is not a medical device and does not replace a white cane, guide dog, sign-language interpreter, caregiver or emergency services.',
  },
  {
    title: '2. Limits of AI assistance',
    body:
      'Text reading, scene descriptions, obstacle warnings, captions and sign recognition are produced by AI and can be wrong or incomplete, especially in poor light, noise or with blurred images. Always confirm medicine names, doses and safety-critical information with a pharmacist, doctor or trusted person. Use walking guidance slowly and together with your usual mobility aids.',
  },
  {
    title: '3. Your disability information (sensitive personal data)',
    body:
      'You choose to share your disability type so the app shows only the features you need. This information, your guardian details and any NGO details are stored securely and used only to personalise the app, keep you safe and verify affiliations. They are never sold. You can view, correct or withdraw consent and request deletion at any time from Settings, as provided by the Digital Personal Data Protection Act, 2023.',
  },
  {
    title: '4. Camera, microphone and location',
    body:
      'Camera images, audio and location are processed only while you use a feature (for example reading text, captions, walking mode or SOS). Images and audio are sent securely to our servers and AI providers for recognition and are not kept after processing. Location is shared with your emergency contacts only when you trigger SOS.',
  },
  {
    title: '5. Emergency SOS',
    body:
      'The SOS feature records an alert with your location and notifies your listed contacts where supported. It depends on your phone, network and battery and may fail. In a life-threatening emergency, also call 112 (India) or your local emergency number.',
  },
  {
    title: '6. Guardian consent',
    body:
      'If the user is under 18 years of age, or has a legal guardian under the Rights of Persons with Disabilities Act, 2016 or the National Trust Act, 1999, the guardian must read these terms and sign on the user\'s behalf. The guardian confirms that the details provided are true and that they will support the user in using the app safely. The user\'s own wishes and dignity must be respected in every decision.',
  },
  {
    title: '7. NGO affiliation and location verification',
    body:
      'If you or your guardian are connected with an NGO, the NGO details and the live location captured at the NGO office are used only to verify that affiliation. They may be shared with that NGO for confirmation. A verification status is set by AccessOne administrators, not by the app.',
  },
  {
    title: '8. Accessibility and your rights',
    body:
      'We design the app to meet WCAG 2.1 AA accessibility guidelines and the accessibility principles of the RPwD Act, 2016. If any part of the app is hard to use, tell us through Settings so we can fix it. Nothing in these terms limits your rights under Indian law.',
  },
  {
    title: '9. Electronic signature',
    body:
      'By signing on screen you agree to these terms. Your electronic signature, name, role (self or guardian), date and time are stored as a record of consent and have the same effect as a handwritten signature under the Information Technology Act, 2000.',
  },
];
