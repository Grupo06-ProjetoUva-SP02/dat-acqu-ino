// importa os bibliotecas necessários
const serialport = require('serialport');
const express = require('express');
const mysql = require('mysql2');

// constantes para configurações
const SERIAL_BAUD_RATE = 9600;
const SERVIDOR_PORTA = 3300;

// habilita ou desabilita a inserção de dados no banco de dados
const HABILITAR_OPERACAO_INSERIR = true;

// função para comunicação serial
const serial = async (
    valoresSensorAnalogico,
    valoresSensorSimulado
) => {

    // conexão com o banco de dados MySQL
    let poolBancoDados = mysql.createPool(
        {
            host: '10.18.32.29',
            user: 'user_insert',
            password: 'Senha@123',
            database: 'vititech',
            port: 3307
        }
    ).promise();

    // lista as portas seriais disponíveis e procura pelo Arduino
    const portas = await serialport.SerialPort.list();
    const portaArduino = portas.find((porta) => porta.vendorId == 2341 && porta.productId == 43);
    if (!portaArduino) {
        throw new Error('O arduino não foi encontrado em nenhuma porta serial');
    }

    // configura a porta serial com o baud rate especificado
    const arduino = new serialport.SerialPort(
        {
            path: portaArduino.path,
            baudRate: SERIAL_BAUD_RATE
        }
    );

    // evento quando a porta serial é aberta
    arduino.on('open', () => {
        console.log(`A leitura do arduino foi iniciada na porta ${portaArduino.path} utilizando Baud Rate de ${SERIAL_BAUD_RATE}`);
    });

    // processa os dados recebidos do Arduino
arduino.pipe(new serialport.ReadlineParser({ delimiter: '\r\n' })).on('data', async (data) => {
    console.log(data);
    const valores = data.split(';');
    const variacao = Math.random() * 12 +(-6)
    const sensorAnalogico = parseInt(valores[0]);
    const sensorSimulado = sensorAnalogico + variacao;
    // let porcentagem = (sensorAnalogico * 100) / umidadeMinima;
    // let porcentagemSimulada = (sensorSimulado * 100) / umidadeMinima;

    // armazena os valores dos sensores nos arrays correspondentes
    valoresSensorAnalogico.push(sensorAnalogico);
    valoresSensorSimulado.push(sensorSimulado);

    // insere os dados no banco de dados (se habilitado)
    if (HABILITAR_OPERACAO_INSERIR) {
        let nivel = 1; 

        // Alerta sensor 1 (umidade)
        if (sensorAnalogico >= 0) {
            if(sensorAnalogico >= 40 && sensorAnalogico <= 70) {
                nivel = 1
            } else if ((sensorAnalogico >= 35 && sensorAnalogico < 40) || (sensorAnalogico >= 65 && sensorAnalogico < 70)) {
                nivel = 2
            } else {
                nivel = 3
            }
        }
        
        if (sensorSimulado > 0 && sensorAnalogico > 6 && sensorAnalogico < 94) {
            if(sensorSimulado >= 40 && sensorSimulado <= 70) {
                nivel = 1
            } else if ((sensorSimulado >= 35 && sensorSimulado < 40) || (sensorSimulado >= 65 && sensorSimulado < 70)) {
                nivel = 2
            } else {
                nivel = 3
            }
        }

        // Inserção na tabela medida (sensor 1)
        await poolBancoDados.execute(
            'INSERT INTO medida (umidade, fk_sensor, nivel_alerta) VALUES (?, ?, ?)',
            [sensorAnalogico, 1, nivel]
        );

        // Inserção na tabela medida (sensor 2)
        await poolBancoDados.execute(
            'INSERT INTO medida (umidade, fk_sensor, nivel_alerta) VALUES (?, ?, ?)',
            [sensorSimulado, 2, nivel]
        );

        console.log("valores inseridos no banco: ", sensorAnalogico);
        console.log("valores inseridos no banco: (sensorSimulado) ", sensorSimulado);
    }
});


    // evento para lidar com erros na comunicação serial
    arduino.on('error', (mensagem) => {
        console.error(`Erro no arduino (Mensagem: ${mensagem}`)
    });
}

// função para criar e configurar o servidor web
const servidor = (
    valoresSensorAnalogico,
    valoresSensorSimulado
) => {
    const app = express();

    // configurações de requisição e resposta
    app.use((request, response, next) => {
        response.header('Access-Control-Allow-Origin', '*');
        response.header('Access-Control-Allow-Headers', 'Origin, Content-Type, Accept');
        next();
    });

    // inicia o servidor na porta especificada
    app.listen(SERVIDOR_PORTA, () => {
        console.log(`API executada com sucesso na porta ${SERVIDOR_PORTA}`);
    });

    // define os endpoints da API para cada tipo de sensor
    app.get('/sensores/analogico', (_, response) => {
        return response.json(valoresSensorAnalogico);
    });
    app.get('/sensores/simulado', (_, response) => {
        return response.json(valoresSensorSimulado);
    });
}

// função principal assíncrona para iniciar a comunicação serial e o servidor web
(async () => {
    // arrays para armazenar os valores dos sensores
    const valoresSensorAnalogico = [];
    const valoresSensorSimulado = [];

    // inicia a comunicação serial
    await serial(
        valoresSensorAnalogico,
        valoresSensorSimulado
    );

    // inicia o servidor web
    servidor(
        valoresSensorAnalogico,
        valoresSensorSimulado
    );
})();