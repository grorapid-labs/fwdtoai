// Switches the example email.
const examples = {
  flight: {
    subject: "Fwd: Your booking to Lisbon", note: "For the summer trip", sender: "From: Example Air",
    body: "Flight EA 204 leaves on 14 May at 07:25 from Terminal 2. One bag of 23 kg is included.", file: "boarding-info.pdf",
    later: "In May, you ask", ask: "When is my flight, and can I bring a suitcase?",
    answer: "14 May at 07:25 from Terminal 2. Yes, one bag up to 23 kg is included.", source: "Found in the email you forwarded on 3 January.",
  },
  flat: {
    subject: "Fwd: Your deposit", note: "Keep until we move out", sender: "From: Anna, your landlord",
    body: "We received your deposit of 1,200. We will return it within 30 days after you hand back the keys.", file: "handover-report.pdf",
    later: "When you move out, you ask", ask: "How long can the landlord keep our deposit?",
    answer: "Anna wrote that you get the 1,200 back within 30 days after you return the keys.", source: "Found in the email you forwarded on 8 February.",
  },
  invoice: {
    subject: "Fwd: Invoice 118 #tax", note: "New desk for the office", sender: "From: Example Furniture",
    body: "Thank you for your order. Your invoice for 349.00 is attached.", file: "invoice-118.pdf",
    later: "At tax time, you ask", ask: "Which invoices did I tag for tax?",
    answer: "One so far: Example Furniture, 349.00, for the office desk.", source: "Found by your #tax tag, in the email from 20 March.",
  },
};
const buttons = document.querySelectorAll("[data-example]");
for (const button of buttons) {
  button.addEventListener("click", () => {
    for (const b of buttons) b.setAttribute("aria-pressed", String(b === button));
    for (const [id, text] of Object.entries(examples[button.dataset.example])) document.getElementById(id).textContent = text;
  });
}
