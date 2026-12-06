/* КОНФИГ */
const preloaderWaitingTime = 1200;
const cardsOnPage = 5;
const BASE_URL = 'https://v-content.practicum-team.ru';
const endpoint = `${BASE_URL}/api/videos?pagination[pageSize]=${cardsOnPage}&`;

/* ЭЛЕМЕНТЫ СТРАНИЦЫ */
const cardsList = document.querySelector('.content__list');
const cardsContainer = document.querySelector('.content__list-container');
const videoContainer = document.querySelector('.result__video-container');
const videoElement = document.querySelector('.result__video');
const form = document.querySelector('.search-form');

/* ТЕМПЛЕЙТЫ */
const cardTmp = document.querySelector('.cards-list-item-template');
const preloaderTmp = document.querySelector('.preloader-template');
const videoNotFoundTmp = document.querySelector('.error-template');
const moreButtonTmp = document.querySelector('.more-button-template');

/* СОСТОЯНИЕ */
let cardsOnPageState = [];
let activeRequest = 0;
let activeVideoChange = 0;

/* ПЕРВОНАЧАЛЬНАЯ ЗАГРУЗКА */
showPreloader(preloaderTmp, videoContainer);
showPreloader(preloaderTmp, cardsContainer);
mainMechanics(endpoint);

/* ПОИСК */
form.addEventListener('submit', (event) => {
  event.preventDefault();
  activeVideoChange += 1;
  cardsList.replaceChildren();
  cardsContainer.querySelector('.more-button')?.remove();
  videoContainer.querySelector('.error')?.remove();
  cardsContainer.querySelector('.error')?.remove();
  showPreloader(preloaderTmp, videoContainer);
  showPreloader(preloaderTmp, cardsContainer);

  const { city, timeArray } = serializeFormData(form);
  const requestUrl = generateFilterRequest(endpoint, city, timeArray);
  mainMechanics(requestUrl);
});

/* ОСНОВНАЯ ЗАГРУЗКА ДАННЫХ */
async function mainMechanics(requestUrl) {
  const requestId = ++activeRequest;

  try {
    const response = await fetch(requestUrl);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (requestId !== activeRequest) return;

    cardsOnPageState = data.results ?? [];
    if (!cardsOnPageState.length) throw new Error('not-found');

    appendCards({
      baseUrl: BASE_URL,
      dataArray: cardsOnPageState,
      cardTmp,
      container: cardsList,
    });

    cardsList.querySelector('.content__card-link')?.classList.add('content__card-link_current');

    setVideo({
      baseUrl: BASE_URL,
      video: videoElement,
      videoUrl: cardsOnPageState[0].video.url,
      posterUrl: cardsOnPageState[0].poster.url,
    });

    await waitForReadyVideo(videoElement);
    if (requestId !== activeRequest) return;
    await delay(preloaderWaitingTime);
    if (requestId !== activeRequest) return;

    removePreloader(videoContainer, '.preloader');
    removePreloader(cardsContainer, '.preloader');
    cardsContainer.classList.add('custom-scrollbar');

    chooseCurrentVideo({
      baseUrl: BASE_URL,
      videoData: cardsOnPageState,
      cardLinksSelector: '.content__card-link',
      currentLinkClassName: 'content__card-link_current',
      mainVideo: videoElement,
    });

    showMoreCards({
      dataArray: data,
      buttonTemplate: moreButtonTmp,
      cardsList,
      buttonSelector: '.more-button',
      initialEndpoint: requestUrl,
      baseUrl: BASE_URL,
      cardTmp,
    });
  } catch (error) {
    if (requestId !== activeRequest) return;
    const message = error.message === 'not-found'
      ? 'Нет подходящих видео =('
      : 'Ошибка получения данных :(';
    showError(videoContainer, videoNotFoundTmp, message);
    removePreloader(videoContainer, '.preloader');
    removePreloader(cardsContainer, '.preloader');
    console.error(error);
  }
}

/* УТИЛИТЫ */
function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function waitForReadyVideo(video) {
  if (video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const onReady = () => {
      cleanup();
      resolve();
    };
    const onError = () => {cleanup();
      reject(new Error('Не удалось загрузить видео'));
    };
    const cleanup = () => {
      video.removeEventListener('canplaythrough', onReady);
      video.removeEventListener('error', onError);
    };

    video.addEventListener('canplaythrough', onReady, { once: true });
    video.addEventListener('error', onError, { once: true });
  });
}

function showPreloader(template, parent) {
  if (parent.querySelector('.preloader')) return;
  parent.append(template.content.cloneNode(true));
}

function removePreloader(parent, selector) {
  parent.querySelector(selector)?.remove();
}

function appendCards({ baseUrl, dataArray, cardTmp: template, container }) {
  const fragment = document.createDocumentFragment();

  dataArray.forEach((videoData) => {
    const node = template.content.cloneNode(true);
    const link = node.querySelector('.content__card-link');
    const thumbnail = node.querySelector('.content__video-card-thumbnail');

    link.id = videoData.id;
    node.querySelector('.content__video-card-title').textContent = videoData.city;
    node.querySelector('.content__video-card-description').textContent = videoData.description;
    thumbnail.src = `${baseUrl}${videoData.thumbnail.url}`;
    thumbnail.alt = videoData.description || `Видео из города ${videoData.city}`;

    fragment.append(node);
  });

  container.append(fragment);
}

function setVideo({ baseUrl, video, videoUrl, posterUrl }) {
  video.pause();
  video.src = `${baseUrl}${videoUrl}`;
  video.poster = `${baseUrl}${posterUrl}`;
  video.load();
}

function serializeFormData(currentForm) {
  const city = currentForm.querySelector('input[name="city"]').value.trim();
  const timeArray = [...currentForm.querySelectorAll('input[name="time"]:checked')]
    .map((checkbox) => checkbox.value);
  return { city, timeArray };
}

function generateFilterRequest(baseEndpoint, city, timeArray) {
  const url = new URL(baseEndpoint);
  url.searchParams.delete('');

  if (city) url.searchParams.set('filters[city][$containsi]', city);

  // Несколько периодов времени объединяются условием OR.
  timeArray.forEach((time, index) => {
    url.searchParams.set(`filters[$or][${index}][time_of_day][$eqi]`, time);
  });

  return url.toString();
}

/* ПЕРЕКЛЮЧЕНИЕ ТЕКУЩЕГО ВИДЕО */
function chooseCurrentVideo({ baseUrl, videoData, cardLinksSelector, currentLinkClassName, mainVideo }) {
  document.querySelectorAll(cardLinksSelector).forEach((link) => {
    link.onclick = async (event) => {
      event.preventDefault();
      const selectedVideo = videoData.find((item) => String(item.id) === String(link.id));
      if (!selectedVideo) return;

      document.querySelectorAll(cardLinksSelector).forEach((card) => {
        card.classList.remove(currentLinkClassName);
      });
      link.classList.add(currentLinkClassName);

      const changeId = ++activeVideoChange;
      videoContainer.querySelector('.error')?.remove();
      showPreloader(preloaderTmp, videoContainer);

      try {
        setVideo({
          baseUrl,
          video: mainVideo,
          videoUrl: selectedVideo.video.url,
          posterUrl: selectedVideo.poster.url,
        });
        await waitForReadyVideo(mainVideo);
        if (changeId !== activeVideoChange) return;
        await delay(preloaderWaitingTime);
        if (changeId === activeVideoChange) removePreloader(videoContainer, '.preloader');
      } catch (error) {
        if (changeId === activeVideoChange) {
          removePreloader(videoContainer, '.preloader');
          showError(videoContainer, videoNotFoundTmp, 'Не удалось загрузить видео :(');
        }
        console.error(error);
      }
    };
  });
}

/* СООБЩЕНИЕ ОБ ОШИБКЕ */
function showError(container, errorTemplate, errorMessage) {
  container.querySelector('.error')?.remove();
  const node = errorTemplate.content.cloneNode(true);
  node.querySelector('.error__title').textContent = errorMessage;
  container.append(node);
}

/* ПАГИНАЦИЯ: ЗАГРУЗКА СЛЕДУЮЩИХ ПЯТИ КАРТОЧЕК */
function showMoreCards({ dataArray, buttonTemplate, cardsList: list, buttonSelector, initialEndpoint, baseUrl, cardTmp: template }) {
  const pagination = dataArray.pagination;
  if (!pagination || pagination.page >= pagination.pageCount) return;

  cardsContainer.querySelector(buttonSelector)?.remove();
  cardsContainer.append(buttonTemplate.content.cloneNode(true));
  const button = cardsContainer.querySelector(buttonSelector);

  button.addEventListener('click', async () => {
    if (button.disabled) return;
    button.disabled = true;
    button.textContent = 'Загрузка…';

    const nextUrl = new URL(initialEndpoint);
    nextUrl.searchParams.set('pagination[page]', String(pagination.page + 1));

    try {
      const response = await fetch(nextUrl.toString());
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const nextData = await response.json();
      if (!nextData.results?.length) throw new Error('Не удалось загрузить дополнительные видео');

      button.remove();
      cardsOnPageState = cardsOnPageState.concat(nextData.results);
      appendCards({ baseUrl, dataArray: nextData.results, cardTmp: template, container: list });
      chooseCurrentVideo({
        baseUrl,
        videoData: cardsOnPageState,
        cardLinksSelector: '.content__card-link',
        currentLinkClassName: 'content__card-link_current',
        mainVideo: videoElement,
      });
      showMoreCards({
        dataArray: nextData,
        buttonTemplate,
        cardsList: list,
        buttonSelector,
        initialEndpoint,
        baseUrl,
        cardTmp: template,
      });
    } catch (error) {
      button.disabled = false;
      button.textContent = 'Повторить загрузку';
      console.error(error);
    }
  });
}