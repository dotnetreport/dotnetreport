using Microsoft.AspNetCore.Authorization;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Caching.Memory;
using ReportBuilder.Web.Controllers;
using System.ComponentModel.DataAnnotations;
using System.Net;
using System.Security.Claims;
namespace ReportBuilder.Web.Models
{

    public static class ClaimsHelper
    {
        public static bool HasAnyRequiredClaim(ClaimsPrincipal user, params string[] requiredClaims)
        {
            if (user?.Identity == null || !user.Identity.IsAuthenticated)
            {
                return false;
            }
            var identity = (ClaimsIdentity)user.Identity;
            return identity.Claims.Any(c => requiredClaims.Contains(c.Type));
        }
    }
    public static class ClaimsStore
    {
        public static List<Claim> AllClaims { get; } = new List<Claim>()
        {
            new Claim(AllowBillingAccess, "Account and Subscription management in Portal"),
            new Claim(AllowManageUsersAndRoles, "Manage Users and Roles in Portal"),
            new Claim(AllowSetupPageAccess, "Allow Setup Page Access in Dotnet Report"),
            new Claim(AllowAdminMode, "Allow Admin Mode Access in Dotnet Report"),
        };

        // Properties for easy access
        public const string AllowBillingAccess = "AllowBillingAccess";
        public const string AllowManageUsersAndRoles = "AllowManageUsersAndRoles";
        public const string AllowSetupPageAccess = "AllowSetupPageAccess";
        public const string AllowAdminMode = "AllowAdminMode";
    }

    public class LoginViewModel
    {
        [Required]
        [Display(Name = "Email")]
        [EmailAddress]
        public string Email { get; set; }

        [Required]
        [DataType(DataType.Password)]
        [Display(Name = "Password")]
        public string Password { get; set; }

        [Display(Name = "Remember me?")]
        public bool RememberMe { get; set; }
    }
    public class RegisterViewModel
    {
        [Display(Name = "Business Name")]
        public string? BusinessName { get; set; }

        [Required]
        [Display(Name = "Primary Contact")]
        public string PrimaryContact { get; set; }


        [Display(Name = "Phone Number")]
        public string? PhoneNumber { get; set; }

        [Required]
        [EmailAddress]
        [Display(Name = "Account Email")]
        public string Email { get; set; }
        public string IpAddress { get; set; } = "";

    }


    public class UserModel
    {
        public string account { get; set; }
        public string dataConnect { get; set; }
        public string? UserName { get; set; } = "";
        public string? Email { get; set; } = "";
        public string? Password { get; set; } = "";
        public string? RoleName { get; set; } = "";
        public string? UserId { get; set; } = "";
        public string? RoleId { get; set; } = "";
        public bool IsActive { get; set; } = false;
    }

    public class LoginResult
    {
        public bool Success { get; set; }
        public string Message { get; set; }
        public string AccountKey { get; set; }
        public string PrivateKey { get; set; }
        public string DataConnect { get; set; }
        public string PrimaryContact { get; set; }
        public UserInfo User { get; set; }
    }
    public class ApiResult<T>
    {
        public bool Success { get; set; }
        public string Message { get; set; }
        public T data { get; set; }
        public ApiResult(bool success, string message, T dt)
        {
            Success = success;
            Message = message;
            data = dt;
        }
    }
    public class UserInfo
    {
        public string Id { get; set; }
        public string Email { get; set; }
        public List<string> Roles { get; set; }
        public List<ClaimInfo> Claims { get; set; }
        public List<string> AllRoles { get; set; }
    }
    public class KeyModel
    {
        public string? account { get; set; }
    }
    public class UserViewModel : KeyModel
    {
        public UserViewModel()
        {
            Claims = new List<UserClaims>();
            Roles = new List<RoleViewModel>();
        }
        public string? UserId { get; set; }
        public bool? IsPrimary { get; set; }
        public string? Name { get; set; }
        public string? Email { get; set; }
        public List<UserClaims> Claims { get; set; }
        public List<RoleViewModel> Roles { get; set; }
    }
    public class UserClaims
    {
        public string ClaimType { get; set; }
        public string ClaimValue { get; set; }
        public bool IsSelected { get; set; }
    }
    public class RoleViewModel : KeyModel
    {
        public string? RoleId { get; set; }
        public string? RoleName { get; set; }
        public bool? IsSelected { get; set; }
    }
    public class ClaimInfo
    {
        public string Type { get; set; }
        public string Value { get; set; }
    }
}
