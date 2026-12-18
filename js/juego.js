/* Minijuego «¿Adivinas el sabor?»: 3 rondas; con 2 aciertos se gana el cupón ADIVINA. */
(function () {
  "use strict";
  var UI = window.UI;
  var CUPON = "ADIVINA";
  var SABORES = [
    { id: "chocolate", nombre: "Chocolate", img: "img/chocolate.jpg",
      pistas: ["Oscuro, intenso y con un toque amargo.", "Su cobertura se derrite en la boca.", "El más oscuro de los tres."] },
    { id: "canela", nombre: "Canela y chancaca", img: "img/canela.jpg",
      pistas: ["Dulce de panela con una especia cálida.", "Huele a postre de la abuela.", "Dorado y brillante, con aroma a canela."] },
    { id: "mani", nombre: "Maní", img: "img/mani.jpg",
      pistas: ["Crocante, con trocitos tostados.", "El más clarito de los tres.", "Lleva un fruto seco tostado entre los granos."] }
  ];

  function mezclar(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  function iniciar(cont) {
    if (!cont) return;
    var rondas, actual, aciertos, bloqueado;

    function empezar() {
      rondas = mezclar(SABORES).map(function (s) {
        return { sabor: s, pista: s.pistas[Math.floor(Math.random() * s.pistas.length)], x: 20 + Math.random() * 60, y: 20 + Math.random() * 60 };
      });
      actual = 0; aciertos = 0; bloqueado = false;
      ronda();
    }

    function ronda() {
      var r = rondas[actual];
      cont.innerHTML =
        '<div class="juego-ronda">' +
        '<div class="juego-foto"><img src="' + r.sabor.img + '" alt="Foto borrosa del sabor misterioso" style="transform-origin:' + r.x + "% " + r.y + '%"></div>' +
        '<div class="juego-pregunta">' +
        '<p class="juego-progreso">Ronda ' + (actual + 1) + " de 3 · Aciertos: " + aciertos + "</p>" +
        '<p class="juego-pista">«' + UI.esc(r.pista) + "»</p>" +
        '<div class="juego-opciones">' +
        mezclar(SABORES).map(function (s) { return '<button type="button" class="opcion" data-sabor="' + s.id + '">' + UI.esc(s.nombre) + "</button>"; }).join("") +
        "</div>" +
        '<p class="juego-resultado" aria-live="polite"></p>' +
        "</div></div>";
      bloqueado = false;
    }

    function responder(id, boton) {
      if (bloqueado) return;
      bloqueado = true;
      var r = rondas[actual];
      var bien = id === r.sabor.id;
      if (bien) aciertos++;
      UI.$$(".opcion", cont).forEach(function (b) {
        b.disabled = true;
        if (b.getAttribute("data-sabor") === r.sabor.id) b.classList.add("correcta");
        else if (b === boton) b.classList.add("incorrecta");
      });
      UI.$(".juego-foto", cont).classList.add("revelada");
      UI.$(".juego-resultado", cont).innerHTML = bien ? "¡Correcto! 🎉" : "Era <strong>" + UI.esc(r.sabor.nombre) + "</strong>.";
      UI.$(".juego-progreso", cont).textContent = "Ronda " + (actual + 1) + " de 3 · Aciertos: " + aciertos;
      setTimeout(function () {
        actual++;
        if (actual < rondas.length) ronda(); else final();
      }, 1500);
    }

    function final() {
      var gano = aciertos >= 2;
      if (gano) {
        UI.guardar("hk_v2_juego_ganado", true);
        UI.confeti();
        cont.innerHTML =
          '<div class="juego-final">' +
          '<p class="juego-gran">' + aciertos + " de 3 🏆</p>" +
          "<p>¡Ganaste un cupón de <strong>S/&nbsp;0.50</strong> para tu pedido!</p>" +
          '<button type="button" class="cupon-premio" data-copiar="' + CUPON + '">' + CUPON + "</button>" +
          '<div class="acciones centrado">' +
          '<button type="button" class="btn dorado" id="juego-usar">Usar en mi carrito</button>' +
          '<button type="button" class="btn claro" id="juego-otra">Jugar otra vez</button>' +
          "</div><p class=\"mini mini-claro\">Un uso por celular, en compras desde S/&nbsp;2.00.</p></div>";
      } else {
        cont.innerHTML =
          '<div class="juego-final">' +
          '<p class="juego-gran">' + aciertos + " de 3</p>" +
          "<p>¡Casi! Necesitas 2 aciertos para ganar el cupón.</p>" +
          '<div class="acciones centrado"><button type="button" class="btn dorado" id="juego-otra">Intentar otra vez</button></div></div>';
      }
    }

    cont.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      if (b.id === "btn-jugar" || b.id === "juego-otra") empezar();
      else if (b.classList.contains("opcion")) responder(b.getAttribute("data-sabor"), b);
      else if (b.id === "juego-usar") {
        UI.CuponCarrito.poner(CUPON);
        UI.toast("Cupón " + CUPON + " listo en tu carrito.");
        var abrir = UI.$("#abrir-carrito");
        if (abrir) abrir.click();
      } else if (b.hasAttribute("data-copiar")) UI.copiar(b.getAttribute("data-copiar"));
    });
  }

  window.HankantiJuego = { iniciar: iniciar };
})();
