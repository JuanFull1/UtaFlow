using System.Data;
using Microsoft.Data.SqlClient;
using UtaFlow.Infrastructure.Authentication;

internal static class CreateTestCommitteeUser
{
    private const string Name = "Comité de Pruebas";
    private const string Email = "comite.pruebas@utaflow.local";

    internal static async Task<int> RunAsync(Func<string> readPassword)
    {
        try
        {
            var machine = Environment.MachineName;
            if (Environment.GetEnvironmentVariable("ASPNETCORE_ENVIRONMENT") != "Development" ||
                Environment.GetEnvironmentVariable("UTAFLOW_CONFIRMED_DEVELOPMENT") != $"{machine}/UtaFlow")
                throw new InvalidOperationException("Confirma el entorno local con UTAFLOW_CONFIRMED_DEVELOPMENT.");
            var cs = new SqlConnectionStringBuilder(Environment.GetEnvironmentVariable("ConnectionStrings__UtaFlow") ?? "");
            var server = cs.DataSource.Split('\\')[0];
            if (cs.InitialCatalog != "UtaFlow" || !new[] { ".", "localhost", "(local)", machine }.Contains(server, StringComparer.OrdinalIgnoreCase))
                throw new InvalidOperationException("Solo se permite la base local UtaFlow.");
            var factory = new SqlConnectionFactory(cs.ConnectionString, allowUntrustedCertificate: true);
            await using var db = await factory.OpenAsync(CancellationToken.None);
            Console.Write("Contraseña COMITE (12-128 caracteres, entrada oculta): ");
            var password = readPassword();
            Console.Write("Confirmar contraseña (entrada oculta): ");
            var confirmation = readPassword();
            if (password.Length is < 12 or > 128 || password != confirmation)
                throw new InvalidOperationException("Contraseña inválida o confirmación distinta; no se creó la cuenta.");
            var hash = new IdentityPasswordService().Hash(password);
            await using var tx = (SqlTransaction)await db.BeginTransactionAsync(IsolationLevel.Serializable);
            await using var cmd = new SqlCommand("""
                IF EXISTS (SELECT 1 FROM dbo.Usuario WITH (UPDLOCK, HOLDLOCK) WHERE Correo=@correo)
                    THROW 55101, 'La cuenta ya existe.', 1;
                DECLARE @Rol TINYINT=(SELECT IdRol FROM dbo.Rol WHERE Codigo='COMITE');
                IF @Rol IS NULL THROW 55102, 'No existe rol COMITE.', 1;
                INSERT dbo.Usuario (Nombre,Correo,ClaveHash,IdRol,Activo)
                OUTPUT INSERTED.IdUsuario VALUES (@nombre,@correo,@hash,@Rol,1);
                """, db, tx);
            cmd.Parameters.Add("@correo", SqlDbType.NVarChar, 200).Value = Email;
            cmd.Parameters.Add("@nombre", SqlDbType.NVarChar, 150).Value = Name;
            cmd.Parameters.Add("@hash", SqlDbType.NVarChar, 255).Value = hash;
            var id = (int)(await cmd.ExecuteScalarAsync())!;
            await using var member = new SqlCommand("INSERT dbo.ComiteMiembro (IdUsuario,Activo) VALUES (@id,1);", db, tx);
            member.Parameters.Add("@id", SqlDbType.Int).Value = id;
            await member.ExecuteNonQueryAsync();
            await tx.CommitAsync();
            password = confirmation = hash = "";
            Console.WriteLine($"Cuenta creada: {Name} <{Email}> (COMITE), id {id}. Contraseña no se muestra ni se guarda.");
            return 0;
        }
        catch (Exception e) when (e is SqlException or InvalidOperationException)
        {
            Console.Error.WriteLine(e is SqlException ? "No se completó la creación de la cuenta por un error SQL." : e.Message);
            return 1;
        }
    }
}
