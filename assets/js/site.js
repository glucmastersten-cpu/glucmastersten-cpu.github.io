/* Lyubomir Katarov — shared site interactions: menu, order dialog, feedback form. */
(function () {
  "use strict";

  var doc = document.documentElement;
  var I18N = window.SITE_I18N || {};

  function apiEndpoint(path) {
    var base = String(window.LK_API_BASE || "").replace(/\/+$/, "");
    return base + path;
  }
  var header = document.querySelector(".site-header");
  var nav = document.getElementById("site-nav");
  var menuToggle = document.querySelector("[data-menu-toggle]");
  var toastEl = document.getElementById("siteToast");
  var toastTimer = null;

  function showToast(message) {
    if (!toastEl || !message) return;
    toastEl.textContent = message;
    toastEl.classList.add("is-show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("is-show"); }, 2000);
  }
  window.showToast = showToast;

  /* ---------- Mobile menu ---------- */
  function setMenu(open) {
    if (!header || !nav || !menuToggle) return;
    header.classList.toggle("is-open", open);
    nav.classList.toggle("is-open", open);
    menuToggle.setAttribute("aria-expanded", open ? "true" : "false");
  }
  if (menuToggle && nav && header) {
    menuToggle.addEventListener("click", function () {
      setMenu(!nav.classList.contains("is-open"));
    });
    nav.addEventListener("click", function (e) {
      if (e.target.closest("a")) setMenu(false);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && nav.classList.contains("is-open")) setMenu(false);
    });
    document.addEventListener("click", function (e) {
      if (nav.classList.contains("is-open") && !header.contains(e.target)) setMenu(false);
    });
    window.addEventListener("resize", function () {
      if (window.innerWidth > 920 && nav.classList.contains("is-open")) setMenu(false);
    });
  }
  function onScroll() {
    if (header) header.classList.toggle("is-scrolled", window.scrollY > 8);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---------- Copy buttons ---------- */
  document.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-copy]");
    if (!btn) return;
    var text = btn.getAttribute("data-copy") || "";
    var done = function () { showToast(I18N.copied || "Скопировано"); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () {});
    } else {
      var ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); done(); } catch (err) {}
      ta.remove();
    }
  });

  /* ---------- Buy / order dialog ---------- */
  var buyDialog = document.getElementById("buyDialog");
  var buyForm = document.getElementById("buyForm");

  function openDialog(dialog) {
    if (!dialog) return;
    if (typeof dialog.showModal === "function") {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }
  }
  function closeDialog(dialog) {
    if (!dialog) return;
    if (typeof dialog.close === "function") dialog.close();
    else dialog.removeAttribute("open");
  }

  function setFieldError(input, on) {
    if (!input) return;
    var wrap = input.closest(".field");
    if (wrap) wrap.classList.toggle("has-error", !!on);
    if (on) input.setAttribute("aria-invalid", "true");
    else input.removeAttribute("aria-invalid");
  }
  function emailLooksValid(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || "").trim());
  }
  function showFormError(el, message) {
    if (!el) return;
    if (message) {
      el.textContent = message;
      el.hidden = false;
    } else {
      el.textContent = "";
      el.hidden = true;
    }
  }

  if (buyDialog && buyForm) {
    var buyFields = buyForm.querySelector(".buy-fields");
    var buySuccess = buyForm.querySelector(".buy-success");
    var buyError = buyForm.querySelector("[data-buy-error]");
    var buySubmit = buyForm.querySelector('button[type="submit"]');
    var orderIdEl = buyForm.querySelector("[data-order-id]");
    var summaryEl = buyForm.querySelector("[data-buy-summary]");
    var priceEl = buyForm.querySelector("[data-buy-price]");
    var titleEl = buyForm.querySelector("[data-buy-title]");
    var kindEl = buyForm.querySelector("[data-buy-kind]");

    function resetBuyForm() {
      buyForm.reset();
      buyForm.dataset.sending = "0";
      if (buyFields) buyFields.hidden = false;
      if (buySuccess) buySuccess.hidden = true;
      showFormError(buyError, "");
      Array.prototype.forEach.call(buyForm.querySelectorAll(".field.has-error"), function (el) {
        el.classList.remove("has-error");
      });
      Array.prototype.forEach.call(buyForm.querySelectorAll("[aria-invalid]"), function (el) {
        el.removeAttribute("aria-invalid");
      });
      if (buySubmit) {
        buySubmit.disabled = false;
        buySubmit.textContent = I18N.orderSubmit || "Отправить заявку";
      }
    }

    document.addEventListener("click", function (e) {
      var trigger = e.target.closest("[data-buy]");
      if (!trigger) return;
      e.preventDefault();
      resetBuyForm();
      var ds = trigger.dataset;
      var form = buyForm;
      form.elements.item_type.value = ds.type || "item";
      form.elements.item_slug.value = ds.slug || "";
      form.elements.item_title.value = ds.title || "";
      form.elements.price.value = ds.price || "";
      if (titleEl) titleEl.textContent = ds.title || "";
      if (summaryEl) summaryEl.textContent = ds.title || "";
      if (priceEl) priceEl.textContent = ds.priceLabel || "";
      if (kindEl) kindEl.textContent = ds.kindLabel || (I18N.orderEyebrow || "Покупка");
      openDialog(buyDialog);
      var first = buyForm.querySelector('input[name="name"]');
      if (first) setTimeout(function () { first.focus(); }, 40);
    });

    document.addEventListener("click", function (e) {
      var closer = e.target.closest("[data-close-dialog]");
      if (closer) {
        var dlg = closer.closest("dialog");
        if (dlg) closeDialog(dlg);
        return;
      }
      if (e.target && e.target.tagName === "DIALOG" && e.target.open) closeDialog(e.target);
    });

    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape") return;
      Array.prototype.forEach.call(document.querySelectorAll("dialog[open]"), function (dlg) {
        if (dlg.id !== "buyDialog" || dlg.querySelector(".modal-card")) return;
      });
    });

    buyForm.addEventListener("submit", function (e) {
      e.preventDefault();
      if (buyForm.dataset.sending === "1") return;

      var nameEl = buyForm.elements.name;
      var emailEl = buyForm.elements.email;
      var nameOk = nameEl.value.trim().length >= 2;
      var emailOk = emailLooksValid(emailEl.value);
      setFieldError(nameEl, !nameOk);
      setFieldError(emailEl, !emailOk);
      if (!nameOk || !emailOk) {
        showFormError(buyError, !nameOk ? (I18N.requiredName || "Укажите имя.") : (I18N.invalidEmail || "Проверьте email."));
        (nameOk ? emailEl : nameEl).focus();
        return;
      }
      showFormError(buyError, "");

      var payload = {
        type: buyForm.elements.item_type.value,
        slug: buyForm.elements.item_slug.value,
        title: buyForm.elements.item_title.value,
        price: Number(buyForm.elements.price.value) || null,
        name: nameEl.value.trim(),
        email: emailEl.value.trim(),
        contact: buyForm.elements.contact.value.trim(),
        payment: buyForm.elements.payment.value,
        comment: buyForm.elements.comment.value.trim(),
        company: buyForm.elements.company.value,
        lang: doc.dataset.lang || "ru",
        page: location.pathname
      };

      buyForm.dataset.sending = "1";
      if (buySubmit) {
        buySubmit.disabled = true;
        buySubmit.textContent = I18N.sending || "Отправляю…";
      }

      fetch(apiEndpoint("/api/orders"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })
        .then(function (res) {
          return res.json().catch(function () { return {}; }).then(function (data) {
            if (!res.ok) throw new Error(data.error || ("HTTP " + res.status));
            return data;
          });
        })
        .then(function (data) {
          buyForm.dataset.sending = "0";
          if (buyFields) buyFields.hidden = true;
          if (buySuccess) buySuccess.hidden = false;
          if (orderIdEl) orderIdEl.textContent = data.id || "—";
          var okBtn = buyForm.querySelector("[data-close-dialog]");
          if (okBtn) okBtn.focus();
        })
        .catch(function (err) {
          buyForm.dataset.sending = "0";
          if (buySubmit) {
            buySubmit.disabled = false;
            buySubmit.textContent = I18N.orderSubmit || "Отправить заявку";
          }
          showFormError(buyError, (I18N.orderError || "Не удалось отправить заявку. Попробуйте ещё раз.") + (err && err.message ? " (" + err.message + ")" : ""));
        });
    });
  }

  /* ---------- Feedback form ---------- */
  var feedbackForm = document.getElementById("feedbackForm");
  if (feedbackForm) {
    var fbSuccess = document.getElementById("feedbackSuccess");
    var fbError = feedbackForm.querySelector("[data-feedback-error]");
    var fbSubmit = feedbackForm.querySelector('button[type="submit"]');

    try {
      var params = new URLSearchParams(location.search);
      var topic = params.get("topic");
      if (topic && feedbackForm.elements.topic) {
        var hasOption = Array.prototype.some.call(feedbackForm.elements.topic.options, function (o) { return o.value === topic; });
        if (hasOption) feedbackForm.elements.topic.value = topic;
      }
      var subject = params.get("subject");
      if (subject && feedbackForm.elements.message && !feedbackForm.elements.message.value) {
        var tpl = I18N.courseStartTemplate || "Здравствуйте! Хочу узнать о старте курса «{subject}».";
        feedbackForm.elements.message.value = tpl.replace("{subject}", subject);
      }
      var service = params.get("service");
      if (service === "site" && feedbackForm.elements.message && !feedbackForm.elements.message.value) {
        feedbackForm.elements.message.value = I18N.serviceSiteTemplate || "Здравствуйте! Хочу заказать разработку сайта. Расскажите, пожалуйста, что нужно для старта.";
      }
      var skill = params.get("skill");
      if (skill && feedbackForm.elements.message && !feedbackForm.elements.message.value) {
        var skillTpl = I18N.skillTemplate || "Здравствуйте! Меня интересует навык для ИИ «{skill}». Расскажите, пожалуйста, как его получить и что нужно для подключения.";
        feedbackForm.elements.message.value = skillTpl.replace("{skill}", skill);
      }
    } catch (err) {}

    feedbackForm.addEventListener("submit", function (e) {
      e.preventDefault();
      if (feedbackForm.dataset.sending === "1") return;
      var nameEl = feedbackForm.elements.name;
      var emailEl = feedbackForm.elements.email;
      var msgEl = feedbackForm.elements.message;
      var nameOk = nameEl.value.trim().length >= 2;
      var emailOk = emailLooksValid(emailEl.value);
      var msgOk = msgEl.value.trim().length >= 5;
      setFieldError(nameEl, !nameOk);
      setFieldError(emailEl, !emailOk);
      setFieldError(msgEl, !msgOk);
      if (!nameOk || !emailOk || !msgOk) {
        showFormError(fbError, !nameOk ? (I18N.requiredName || "Укажите имя.") : !emailOk ? (I18N.invalidEmail || "Проверьте email.") : (I18N.requiredMessage || "Напишите сообщение (минимум 5 символов)."));
        (!nameOk ? nameEl : !emailOk ? emailEl : msgEl).focus();
        return;
      }
      showFormError(fbError, "");
      feedbackForm.dataset.sending = "1";
      if (fbSubmit) {
        fbSubmit.disabled = true;
        fbSubmit.textContent = I18N.sending || "Отправляю…";
      }
      var payload = {
        name: nameEl.value.trim(),
        email: emailEl.value.trim(),
        topic: feedbackForm.elements.topic.value,
        message: msgEl.value.trim(),
        company: feedbackForm.elements.company ? feedbackForm.elements.company.value : "",
        lang: doc.dataset.lang || "ru",
        page: location.pathname
      };
      fetch(apiEndpoint("/api/feedback"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })
        .then(function (res) {
          return res.json().catch(function () { return {}; }).then(function (data) {
            if (!res.ok) throw new Error(data.error || ("HTTP " + res.status));
            return data;
          });
        })
        .then(function () {
          feedbackForm.dataset.sending = "0";
          feedbackForm.hidden = true;
          if (fbSuccess) {
            fbSuccess.hidden = false;
            var focusEl = fbSuccess.querySelector("[data-feedback-reset]");
            if (focusEl) focusEl.focus();
          }
        })
        .catch(function (err) {
          feedbackForm.dataset.sending = "0";
          if (fbSubmit) {
            fbSubmit.disabled = false;
            fbSubmit.textContent = I18N.feedbackSubmit || "Отправить сообщение";
          }
          showFormError(fbError, (I18N.feedbackError || "Не удалось отправить сообщение. Попробуйте ещё раз.") + (err && err.message ? " (" + err.message + ")" : ""));
        });
    });

    var resetBtn = document.querySelector("[data-feedback-reset]");
    if (resetBtn && fbSuccess) {
      resetBtn.addEventListener("click", function () {
        feedbackForm.reset();
        feedbackForm.hidden = false;
        fbSuccess.hidden = true;
        if (fbSubmit) {
          fbSubmit.disabled = false;
          fbSubmit.textContent = I18N.feedbackSubmit || "Отправить сообщение";
        }
        showFormError(fbError, "");
        var first = feedbackForm.querySelector('input[name="name"]');
        if (first) first.focus();
      });
    }
  }

  /* ---------- Consultation request form ---------- */
  var consultForm = document.getElementById("consultationForm");
  if (consultForm) {
    var cSuccess = document.getElementById("consultSuccess");
    var cError = consultForm.querySelector("[data-consult-error]");
    var cSubmit = consultForm.querySelector('button[type="submit"]');
    var cSubmitLabel = consultForm.querySelector("[data-consult-submit-label]");
    var cIdEl = cSuccess ? cSuccess.querySelector("[data-consult-id]") : null;
    var cTopic = consultForm.elements.topic;

    function selectConsultTopic(value) {
      if (!cTopic) return;
      var has = Array.prototype.some.call(cTopic.options, function (o) { return o.value === value; });
      if (has) {
        cTopic.value = value;
        var wrap = cTopic.closest(".field");
        if (wrap) {
          wrap.classList.add("is-picked");
          setTimeout(function () { wrap.classList.remove("is-picked"); }, 1600);
        }
      }
    }

    try {
      var cParams = new URLSearchParams(location.search);
      var cPreset = cParams.get("topic");
      if (cPreset) selectConsultTopic(cPreset);
    } catch (err) {}

    document.addEventListener("click", function (e) {
      var card = e.target.closest("[data-consult-topic]");
      if (!card) return;
      selectConsultTopic(card.getAttribute("data-consult-topic") || "");
    });

    consultForm.addEventListener("submit", function (e) {
      e.preventDefault();
      if (consultForm.dataset.sending === "1") return;
      var nameEl = consultForm.elements.name;
      var emailEl = consultForm.elements.email;
      var msgEl = consultForm.elements.message;
      var nameOk = nameEl.value.trim().length >= 2;
      var emailOk = emailLooksValid(emailEl.value);
      var msgOk = msgEl.value.trim().length >= 5;
      setFieldError(nameEl, !nameOk);
      setFieldError(emailEl, !emailOk);
      setFieldError(msgEl, !msgOk);
      if (!nameOk || !emailOk || !msgOk) {
        showFormError(cError, !nameOk ? (I18N.requiredName || "Укажите имя.") : !emailOk ? (I18N.invalidEmail || "Проверьте email.") : (I18N.requiredMessage || "Напишите сообщение (минимум 5 символов)."));
        (!nameOk ? nameEl : !emailOk ? emailEl : msgEl).focus();
        return;
      }
      showFormError(cError, "");
      consultForm.dataset.sending = "1";
      if (cSubmit) {
        cSubmit.disabled = true;
        if (cSubmitLabel) cSubmitLabel.textContent = I18N.sending || "Отправляю…";
      }
      var payload = {
        name: nameEl.value.trim(),
        email: emailEl.value.trim(),
        topic: cTopic ? cTopic.value : "other",
        format: consultForm.elements.format ? consultForm.elements.format.value : "unknown",
        time: consultForm.elements.time ? consultForm.elements.time.value.trim() : "",
        contact: consultForm.elements.contact ? consultForm.elements.contact.value.trim() : "",
        message: msgEl.value.trim(),
        company: consultForm.elements.company ? consultForm.elements.company.value : "",
        lang: doc.dataset.lang || "ru",
        page: location.pathname
      };
      fetch(apiEndpoint("/api/consultations"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })
        .then(function (res) {
          return res.json().catch(function () { return {}; }).then(function (data) {
            if (!res.ok) throw new Error(data.error || ("HTTP " + res.status));
            return data;
          });
        })
        .then(function (data) {
          consultForm.dataset.sending = "0";
          if (cIdEl) cIdEl.textContent = data.id || "—";
          consultForm.hidden = true;
          if (cSuccess) {
            cSuccess.hidden = false;
            var focusEl = cSuccess.querySelector("[data-consult-reset]");
            if (focusEl) focusEl.focus();
          }
          if (location.hash !== "#consultForm") {
            var target = document.getElementById("consultForm");
            if (target && target.scrollIntoView) target.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        })
        .catch(function (err) {
          consultForm.dataset.sending = "0";
          if (cSubmit) {
            cSubmit.disabled = false;
            if (cSubmitLabel) cSubmitLabel.textContent = I18N.consultSubmit || "Отправить заявку";
          }
          showFormError(cError, (I18N.consultError || "Не удалось отправить заявку на консультацию. Попробуйте ещё раз.") + (err && err.message ? " (" + err.message + ")" : ""));
        });
    });

    var cReset = document.querySelector("[data-consult-reset]");
    if (cReset && cSuccess) {
      cReset.addEventListener("click", function () {
        consultForm.reset();
        consultForm.hidden = false;
        cSuccess.hidden = true;
        if (cSubmit) {
          cSubmit.disabled = false;
          if (cSubmitLabel) cSubmitLabel.textContent = I18N.consultSubmit || "Отправить заявку";
        }
        showFormError(cError, "");
        if (cTopic) selectConsultTopic(cTopic.value);
        var first = consultForm.querySelector('input[name="name"]');
        if (first) first.focus();
      });
    }
  }
})();
