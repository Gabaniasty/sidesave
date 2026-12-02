// Where the app looks for new versions: a GitHub repository's Releases.
// Fill in `owner` (your GitHub user or organisation) once the repository exists, and add the same values to
// "publish" in package.json. While `owner` is empty the app doesn't check for updates.
module.exports = {
  provider: 'github',
  owner: 'Gabaniasty',
  repo: 'sidesave',
};
