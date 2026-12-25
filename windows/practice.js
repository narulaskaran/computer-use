const button = document.querySelector("button");
button.addEventListener("click", () => {
  const next = button.textContent === "Next";
  document.querySelector("strong").textContent = next
    ? "Click received"
    : "Ready to try";
  document.querySelector("#detail").textContent = next
    ? "Reset to run the same test again."
    : "Next changes only this practice card.";
  button.textContent = next ? "Reset" : "Next";
});
