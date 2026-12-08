(() => {
  const arrival = document.getElementById('arrival');
  const departure = document.getElementById('departure');
  const status = document.getElementById('availabilityStatus');
  if (!arrival || !departure || !status) return;
  let controller;
  let request = 0;

  async function check() {
    const current = ++request;
    if (controller) controller.abort();
    const a = arrival.value;
    const d = departure.value;
    if (!a || !d) {
      status.textContent = 'Choose arrival and departure dates to check the reservations calendar.';
      status.dataset.state = 'idle';
      return;
    }
    const nights = (Date.parse(d + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000;
    if (nights < 7) {
      status.textContent = 'A minimum seven-night stay is required.';
      status.dataset.state = 'unavailable';
      return;
    }
    status.textContent = 'Checking the reservations calendar…';
    status.dataset.state = 'checking';
    controller = new AbortController();
    try {
      const response = await fetch('/api/availability?arrival=' + encodeURIComponent(a) + '&departure=' + encodeURIComponent(d), { signal: controller.signal });
      const result = await response.json();
      if (current !== request) return;
      if (response.ok && result.configured && result.available) {
        status.textContent = 'These dates are available.';
        status.dataset.state = 'available';
      } else if (response.ok && result.configured && !result.available) {
        status.textContent = 'These dates are unavailable. Please choose another stay.';
        status.dataset.state = 'unavailable';
      } else if (response.ok && !result.configured) {
        status.textContent = 'Calendar connection setup is pending; dates require owner confirmation.';
        status.dataset.state = 'pending';
      } else {
        status.textContent = result.error || 'We could not check these dates. Please try again or contact the owner.';
        status.dataset.state = 'error';
      }
    } catch (error) {
      if (error.name !== 'AbortError' && current === request) {
        status.textContent = 'We could not check these dates. Please try again or contact the owner.';
        status.dataset.state = 'error';
      }
    }
  }
  arrival.addEventListener('change', check);
  departure.addEventListener('change', check);
})();