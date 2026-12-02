exports.shouldInitialize = function shouldInitialize(enabled, savedVersion) {
  return enabled && savedVersion !== 3
}

exports.defaultLayout = function defaultLayout() {
  return { orientation: 0, groups: [{ size: 1 }] }
}
