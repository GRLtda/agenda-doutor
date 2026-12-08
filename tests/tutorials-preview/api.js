// This preview never contacts the actual API or storage.
export async function getTutorialCatalog() {
  return { lessons: window.__TUTORIAL_PREVIEW_NATIVE__ ? [{ id: '01', provider: 'native' }] : [] }
}
export async function getTutorialPlayback() {
  if (window.__TUTORIAL_PREVIEW_NATIVE__)
    return {
      url: `https://tutorial-preview.invalid/01.mp4?Signature=synthetic&attempt=${Date.now()}`,
    }
  throw new Error('No video configured in preview')
}
