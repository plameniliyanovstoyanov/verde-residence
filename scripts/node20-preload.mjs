if (typeof Map.groupBy !== "function") {
  Object.defineProperty(Map, "groupBy", {
    value(items, callback) {
      const map = new Map();
      let index = 0;
      for (const item of items) {
        const key = callback(item, index);
        index += 1;
        const bucket = map.get(key);
        if (bucket) bucket.push(item);
        else map.set(key, [item]);
      }
      return map;
    },
  });
}
