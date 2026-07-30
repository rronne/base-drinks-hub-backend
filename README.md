# 🍹 Base Drinks Hub - Backend

Backend oficial da plataforma **Base Drinks Hub**, desenvolvido para gerenciar dispositivos IoT, autenticação de usuários, comunicação MQTT e operações dos totens inteligentes.

---

## 📖 Sobre o projeto

O Base Drinks Hub é uma solução IoT desenvolvida para automatizar e gerenciar totens inteligentes de bebidas.

Este repositório contém a API responsável pela comunicação entre o dashboard administrativo, banco de dados e dispositivos ESP32.

A versão pública foi preparada para fins de demonstração e portfólio, mantendo protegidas informações e implementações proprietárias utilizadas em produção.

---

## 🚀 Funcionalidades

- Autenticação JWT
- Gerenciamento de usuários
- API REST
- Comunicação MQTT
- Monitoramento de dispositivos
- Controle dos reservatórios
- Configuração remota
- Gerenciamento de eventos
- Persistência em MongoDB
- Heartbeat dos dispositivos

---

## 🛠 Tecnologias

- Node.js
- Express
- MongoDB
- Mongoose
- Socket.IO
- MQTT
- JWT
- dotenv
- CORS

---

## 📂 Estrutura

```
src/
├── config/
├── middleware/
├── models/
├── routes/
├── services/
```

---

## 🏗 Arquitetura

![Arquitetura](docs/architecture.png)

### Fluxo da aplicação

```text
React Dashboard
        │
 REST API / WebSocket
        │
        ▼
Node.js Backend
        │
 ├── MongoDB
 └── MQTT Broker
        │
     ESP32 Devices
```

## ⚙️ Configuração

Clone o projeto

```bash
git clone https://github.com/rronne/base-drinks-hub-backend.git
```

Instale as dependências

```bash
npm install
```

Crie o arquivo `.env`

```bash
cp .env.example .env
```

Inicie o servidor

```bash
npm run dev
```

---

## 🔐 Variáveis de ambiente

As variáveis necessárias encontram-se em:

```
.env.example
```

---

## 🔒 Segurança

Esta versão pública possui remoção de:

- Credenciais
- Tokens
- URLs privadas
- Configurações de produção
- Informações sensíveis

---

## 📄 Licença

Este projeto está licenciado sob a licença MIT.

---

## 👨‍💻 Autor

**Rogério Ronne**

Full Stack & IoT Developer

---

⭐ Caso este projeto tenha sido útil, considere deixar uma estrela no repositório.