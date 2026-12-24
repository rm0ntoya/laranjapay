import { authenticator } from "otplib";
import QRCode from "qrcode";

// Gera uma chave secreta
const secret = authenticator.generateSecret();

console.log("=================================");
console.log("CHAVE SECRETA:");
console.log(secret);
console.log("=================================");

// Gera a URL padrão otpauth
const otpauth = authenticator.keyuri(
    "ruan@email.com",      // usuário
    "Meu Sistema",         // nome do aplicativo
    secret
);

console.log("\nURL OTPAUTH:");
console.log(otpauth);

// Gera um QRCode no terminal
QRCode.toString(otpauth, { type: "terminal" }, (err, qr) => {
    if (err) return console.log(err);

    console.log("\nEscaneie este QR Code com o Google Authenticator:\n");
    console.log(qr);
});

// Mostra o código atual e atualiza automaticamente
function mostrarCodigo() {
    const code = authenticator.generate(secret);

    const restante = 30 - (Math.floor(Date.now() / 1000) % 30);

    console.clear();

    console.log("Google Authenticator Demo");
    console.log("-------------------------");
    console.log("Secret:");
    console.log(secret);
    console.log();
    console.log("Código:");
    console.log(code);
    console.log();
    console.log("Expira em:", restante, "segundos");
}

mostrarCodigo();

setInterval(mostrarCodigo, 1000);