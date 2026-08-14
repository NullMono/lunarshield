const menuToggle = document.querySelector(".menu-toggle");
const navLinks = document.querySelector(".nav-links");
const quoteForm = document.querySelector("#quoteForm");
const formMessage = document.querySelector("#formMessage");

menuToggle?.addEventListener("click", () => {
  const isOpen = navLinks.classList.toggle("open");
  menuToggle.setAttribute("aria-expanded", String(isOpen));
});

document.querySelectorAll(".nav-links a").forEach(link => {
  link.addEventListener("click", () => {
    navLinks.classList.remove("open");
    menuToggle?.setAttribute("aria-expanded", "false");
  });
});

const year = document.querySelector("#year");
if (year) {
  year.textContent = new Date().getFullYear();
}

quoteForm?.addEventListener("submit", async (event) => {
  event.preventDefault();

  const submitButton = quoteForm.querySelector('button[type="submit"]');

  if (!submitButton) return;

  const formData = new FormData(quoteForm);

  const payload = {
    name: formData.get("name"),
    email: formData.get("email"),
    service: formData.get("service"),
    message: formData.get("message")
  };

  formMessage.textContent = "Sending...";
  formMessage.style.color = "";
  submitButton.disabled = true;

  try {
    // Because Express serves this same website, a relative URL works
    // both on localhost and on your laptop's LAN address.
    const response = await fetch("/api/quote", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });

    const result = await response.json();

    if (!response.ok || !result.success) {
      throw new Error(result.message || "Something went wrong.");
    }

    formMessage.textContent =
      "Thanks! Your request has been sent to LunarShield.";
    quoteForm.reset();
  } catch (error) {
    console.error("Form submission error:", error);
    formMessage.textContent =
      error.message || "Unable to send your request. Please try again.";
  } finally {
    submitButton.disabled = false;
  }
});
