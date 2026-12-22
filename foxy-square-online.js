var FC = FC || {};
FC.onLoad = function () {
  FC.client.on('ready.done', function () {
    foxyAddToCart();

    let previousUrl = location.pathname;
    const urlObserver = new MutationObserver(function () {
      if (location.pathname !== previousUrl) {
        previousUrl = location.pathname;
        foxyAddToCart();
        document.querySelector('#foxy-add-btn')?.remove();
      }
    });
    urlObserver.observe(document, { subtree: true, childList: true });

    function foxyAddToCart() {
      const buttonObserver = new MutationObserver(function (mutationsList) {
        if (mutationsList.some((mutation) => mutation.type === 'childList')) {
          // mini-cart link
          const cartBtnIcon = document.querySelector('button.cart-icon svg');
          const foxyMiniCart = document.querySelector('#foxy-mini-cart');
          if (!!cartBtnIcon && !foxyMiniCart) {
            const cartBtn = document.querySelector('button.cart-icon');
            const cartLink = document.createElement('a');
            cartLink.href = `https://${FC.settings.storedomain}/cart?cart=view`;
            cartLink.id = 'foxy-mini-cart';
            const clonedBtn = cartBtn.cloneNode(true);
            cartLink.appendChild(clonedBtn);
            cartBtn.parentNode.replaceChild(cartLink, cartBtn);
          }

          // mini-cart quantity
          const cartQty = document.querySelector('.nav-icon__cart-number');
          if (!!cartQty && !cartQty.hasAttribute('data-fc-id')) {
            cartQty.setAttribute('data-fc-id', 'minicart-quantity');
          }

          // add to cart button
          const buttonWrapper = Array.from(
            document.querySelectorAll('[showaddtocartbutton="true"]')
          ).find((el) => el.getBoundingClientRect().width !== 0);
          const foxyAddBtn = document.querySelector('#foxy-add-btn');

          if (!!buttonWrapper && !foxyAddBtn) {
            const button =
              buttonWrapper.querySelector('button') ||
              buttonWrapper.closest('button');

            buttonObserver.disconnect();

            const newButton = button.cloneNode(true);
            newButton.children[1].remove();
            newButton.id = 'foxy-add-btn';
            button.parentNode.replaceChild(newButton, button);
            newButton.addEventListener('click', clickEventListener);

            function clickEventListener() {
              const name =
                document.querySelector('.product__title')?.innerText || '';
              const price =
                document.querySelector('.product__price')?.lastElementChild
                  ?.innerText || '';
              const image =
                Array.from(
                  document.querySelectorAll('.carousel__image img')
                ).find((el) => el.src)?.src || '';
              const quantity =
                document.querySelectorAll('.quantity__wrapper span')[2]
                  ?.innerText || 1;

              const productOptions = getProductOptions();
              const missingOption = productOptions.find(
                (option) => option.required && !option.value
              );
              if (missingOption) {
                alert(
                  missingOption.isUnnamed
                    ? 'Please choose an option'
                    : `Please choose an option for ${missingOption.label}`
                );
                return;
              }

              if (!name || !price) {
                console.error('Foxy: Missing product name or price');
                alert('Unable to add this product to cart');
                return;
              }

              const params = [
                ['name', name],
                ['price', price],
                ['quantity', quantity],
                ['image', image],
                ...productOptions
                  .filter((option) => option.value)
                  .map((option) => [option.name, option.value]),
              ];

              FC.client.event('cart-submit').trigger({
                data: { cart: 'add' },
                url: `https://${FC.settings.storedomain}/cart?${params
                  .map(
                    ([key, value]) =>
                      `${encodeURIComponent(key)}=${encodeURIComponent(value)}`
                  )
                  .join('&')}`,
              });
            }
          }
        }
      });

      buttonObserver.observe(document.body, {
        childList: true,
        subtree: true,
      });
    }

    // Read every option group on the product page. Square shows them as a
    // dropdown, radio buttons, checkboxes or a text field.
    function getProductOptions() {
      const allGroups = Array.from(document.querySelectorAll('.form-item'));
      // Skip hidden copies of the same option
      const visibleGroups = allGroups.filter(
        (el) => el.getBoundingClientRect().width !== 0
      );
      const groups = (visibleGroups.length > 0 ? visibleGroups : allGroups)
        .map((el) => {
          const labelEl = el.querySelector('.form-label');
          return {
            el,
            label: labelEl?.innerText.trim() || 'Option',
            isModifier: !!labelEl?.id.startsWith('modifier-label'),
            // Variations without an option name get a generic label from Square
            isUnnamed: !labelEl || labelEl.id.startsWith('flat-variation-label'),
          };
        })
        .filter(({ el, isModifier }) =>
          el.querySelector(
            isModifier
              ? 'select, input, textarea'
              : 'select, input[type="radio"], input[type="checkbox"]'
          )
        );
      // Existing stores rely on a single dropdown being passed as "Option"
      const isSingleDropdown =
        groups.length === 1 && !!groups[0].el.querySelector('select');
      const usedNames = [];

      return groups.map(({ el, label, isModifier, isUnnamed }) => ({
        label,
        name: getOptionName(
          isUnnamed || isSingleDropdown ? 'Option' : label,
          usedNames
        ),
        value: getOptionValue(el),
        isUnnamed,
        // Variations always need a choice, modifiers only when marked so
        required:
          !isModifier ||
          Array.from(el.querySelectorAll('p')).some((p) =>
            /^required$/i.test(p.innerText.trim())
          ),
      }));
    }

    function getOptionName(label, usedNames) {
      // Names that Foxy's cart would not treat as a product option
      const isReserved =
        /^(name|price|code|parent_code|quantity|quantity_min|quantity_max|category|weight|length|width|height|image|url|expires|shipto|coupon|gift_card|cart|empty|redirect|output|callback|locale|template_set|item_count|is_anonymous|customer_email)$/i.test(
          label
        ) || /^(_|sub_|discount_|billing_|shipping_|utm_|fc|[hx]:|\d{1,3}:)/i.test(
          label
        );
      // Square brackets would turn the option into a list and drop it
      const baseName = (isReserved ? `Option ${label}` : label)
        .replace(/\[/g, '(')
        .replace(/\]/g, ')');

      let name = baseName;
      for (let i = 2; usedNames.includes(name); i++) {
        name = `${baseName} ${i}`;
      }
      usedNames.push(name);

      return name;
    }

    function getOptionValue(group) {
      const select = group.querySelector('select');
      if (select) {
        return select.value ? select.selectedOptions[0].innerText.trim() : '';
      }

      const choices = group.querySelectorAll(
        'input[type="radio"], input[type="checkbox"]'
      );
      if (choices.length > 0) {
        return Array.from(choices)
          .filter((choice) => choice.checked)
          .map((choice) => {
            const choiceLabel = choice.closest('label');
            return (
              choiceLabel?.querySelector('p span') || choiceLabel
            )?.innerText.trim();
          })
          .filter(Boolean)
          .join(', ');
      }

      // Remove braces from typed text, Foxy reads them as price modifiers
      return group
        .querySelector('input, textarea')
        .value.replace(/[{}]/g, '')
        .trim();
    }
  });
};
