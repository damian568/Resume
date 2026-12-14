var text = document.querySelector('.text');
var percent = document.querySelector('.percent');
var progress = document.querySelector('.progress');
var loadingDiv = document.querySelector('.div-loading');
var count = 0;
var loading = setInterval(animate, 18);

function animate() {
  count += 2;
  progress.style.width = count + '%';
  percent.textContent = count + '%';

  if (count >= 100) {
    clearInterval(loading);
    text.textContent = 'Ready.';
    text.classList.add('add');

    setTimeout(() => {
      // Zoom the loader away; the page fades in once it has gone.
      loadingDiv.classList.add('done');
      loadingDiv.style.opacity = 0;

      setTimeout(() => {
        loadingDiv.style.display = 'none';
        document.body.classList.remove('loading');
        document.querySelector('#container').style.opacity = 1;
        document.querySelector('#footer').style.opacity = 1;
        // Lets the entrance animations (JS/effects.js) start in sync.
        document.dispatchEvent(new Event('site:loaded'));
      }, 800);
    }, 400);
  }
}
