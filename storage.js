// Nyx Store 3.0 — Browser storage helpers
//
// The cart lives in the browser, not on the server. That makes it per-visitor by
// construction (no shared cart between shoppers) and removes /cart from the API.
// Only productId + quantity are sent to the server at checkout; prices are
// recomputed there.
//
// Order receipts are also kept here: [{ id, token, orderCode, total, createdAt }]
// so "My Orders" can re-open them with their access tokens.
(function (global) {
  var CART_KEY = 'nyxCartV1';
  var ORDERS_KEY = 'nyxMyOrdersV1';
  var MAX_HISTORY = 25;

  function readJson(key, fallback) {
    try {
      var parsed = JSON.parse(global.localStorage.getItem(key) || 'null');
      return parsed == null ? fallback : parsed;
    } catch (error) {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try {
      global.localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      // Storage full or blocked (private mode): the cart simply stays in memory.
      console.warn('Could not persist to localStorage', error);
    }
  }

  // --- cart ---------------------------------------------------------------
  function cart() {
    var items = readJson(CART_KEY, []);
    return Array.isArray(items) ? items : [];
  }

  function saveCart(items) {
    writeJson(CART_KEY, items);
    return items;
  }

  function add(product, quantity) {
    var items = cart();
    var qty = Math.max(1, Number(quantity) || 1);
    var existing = items.find(function (item) {
      return String(item.productId) === String(product.id);
    });

    if (existing) {
      existing.quantity += qty;
    } else {
      items.push({
        productId: String(product.id),
        sku: product.sku || '',
        name: product.name,
        price: Number(product.price) || 0,
        image: product.image || '',
        quantity: qty
      });
    }
    return saveCart(items);
  }

  function setQuantity(productId, quantity) {
    var items = cart();
    var next = Number(quantity);
    if (!(next > 0)) return remove(productId);

    var item = items.find(function (entry) {
      return String(entry.productId) === String(productId);
    });
    if (!item) return items;

    item.quantity = next;
    return saveCart(items);
  }

  function remove(productId) {
    var items = cart().filter(function (item) {
      return String(item.productId) !== String(productId);
    });
    return saveCart(items);
  }

  function clear() {
    return saveCart([]);
  }

  function count() {
    return cart().reduce(function (sum, item) {
      return sum + Math.max(1, Number(item.quantity) || 1);
    }, 0);
  }

  // --- order receipts -----------------------------------------------------
  function rememberOrder(order, token) {
    if (!order || !order.id || !token) return;
    var saved = readJson(ORDERS_KEY, []);
    if (!Array.isArray(saved)) saved = [];

    var receipt = {
      id: order.id,
      token: token,
      orderCode: order.orderCode || order.id,
      total: order.total,
      paymentMethod: order.paymentMethod,
      createdAt: order.createdAt || new Date().toISOString()
    };

    saved = saved.filter(function (entry) {
      return entry.id !== receipt.id;
    });
    saved.unshift(receipt);
    writeJson(ORDERS_KEY, saved.slice(0, MAX_HISTORY));
  }

  function orderHistory() {
    var saved = readJson(ORDERS_KEY, []);
    return Array.isArray(saved) ? saved : [];
  }

  function forgetOrders() {
    writeJson(ORDERS_KEY, []);
  }

  global.NyxCart = {
    read: cart,
    add: add,
    setQuantity: setQuantity,
    remove: remove,
    clear: clear,
    count: count
  };

  global.NyxOrders = {
    remember: rememberOrder,
    list: orderHistory,
    clear: forgetOrders
  };
})(window);
